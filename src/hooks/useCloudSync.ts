import { useState, useCallback, useRef, useEffect } from 'react';
import { AppState } from '../types';
import { GoogleDriveAPI } from '../lib/googleDriveApi';
import { getSyncFingerprint } from '../utils/syncFingerprint';
import { decideCloudSyncAction } from '../utils/syncDecision';

import { getDeviceCode } from '../lib/utils';

export function useCloudSync(
  state: AppState, 
  setState: React.Dispatch<React.SetStateAction<AppState>>,
  setDungeons: React.Dispatch<React.SetStateAction<any[]>>,
  setMajorDungeons: React.Dispatch<React.SetStateAction<any[]>>
) {
  const [isSyncing, setIsSyncing] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isCooledDown, setIsCooledDown] = useState(false);
  const cooldownEndRef = useRef<number>(0);
  const [syncCheckResult, setSyncCheckResult] = useState<{
    status: 'no_save' | 'cloud_newer' | 'local_newer';
    cloudData?: any;
    code: string;
  } | null>(null);

  const [isInitialSyncCheckDone, setIsInitialSyncCheckDone] = useState(false);
  const activeSyncRequestRef = useRef<number>(0);
  const activeCheckRequestRef = useRef<number>(0);

  /**
   * After the user picks a side in a conflict the state changes (account token,
   * syncProvider, secretCode), which re-runs the startup check. That second pass
   * compares a save against a copy of itself taken seconds earlier and can land
   * on "different" by a hair, popping the comparison modal again right after the
   * user just finished resolving it. Suppress automatic checks for a moment.
   */
  const suppressAutoCheckUntilRef = useRef<number>(0);

  const delay = (ms: number) => new Promise(res => setTimeout(res, ms));

  const stripVolatile = useCallback((dataObj: any) => {
    if (!dataObj || !dataObj.state) return dataObj;
    const { 
      lastUpdated, 
      syncHistory, 
      deviceType, 
      deviceNickname,
      deviceCode,
      pushSubscription, 
      secretCode, 
      googleDriveTokens, 
      googleDriveFileId, 
      webdavSettings, 
      syncProvider,
      isGoogleDriveUnlocked,
      isRedisUnlocked,
      account,
      // Bring-your-own model keys. They are bearer credentials for someone
      // else's account: a leaked one costs the owner real money and cannot be
      // revoked by us. sync.ts stores the payload as plain JSON with no
      // encryption, so these never leave the device — same rule already applied
      // to the session token, the WebDAV password and the Drive tokens above.
      sageApiKey,
      sageModels,
      ...restState 
    } = dataObj.state;
    return {
      ...dataObj,
      state: restState
    };
  }, []);

  // Invalidate any ongoing requests when provider/code is cleared (Cross-tab safety)
  useEffect(() => {
    if (!state.account?.token && !state.secretCode && !state.syncProvider && !state.googleDriveTokens && !state.webdavSettings) {
      activeSyncRequestRef.current++;
    }
  }, [state.account?.token, state.secretCode, state.syncProvider, state.googleDriveTokens, state.webdavSettings]);

  const logSyncEvent = useCallback((
    type: 'login' | 'force_sync' | 'local_to_cloud' | 'cloud_to_local' | 'cancel_login' | 'unbind_local' | 'delete_cloud', 
    code: string,
    status: 'success' | 'failed' | 'cancelled' | 'pending' = 'success',
    error?: string,
    syncMethod?: 'Manual' | 'Immediate' | 'Interval polling' | 'Visibility API Active',
    syncProvider?: 'Redis' | 'Google Drive' | 'WebDAV'
  ) => {
    setState(prev => {
      const newHistory = [...(prev.syncHistory || [])];
      newHistory.unshift({ 
        type, 
        code, 
        status,
        error,
        timestamp: new Date().toISOString(), 
        deviceType: prev.deviceType,
        deviceNickname: prev.deviceNickname,
        deviceCode: getDeviceCode(),
        syncMethod,
        syncProvider: syncProvider || (prev.syncProvider as any) || 'Redis'
      });
      if (newHistory.length > 50) newHistory.pop();
      return { ...prev, syncHistory: newHistory };
    });
  }, [setState]);

  const syncToCloud = useCallback(async (
    forceOverwrite = false, 
    specificState?: AppState,
    syncMethod: 'Manual' | 'Immediate' | 'Interval polling' | 'Visibility API Active' = 'Manual',
    options?: { localDirtyAt?: number; onSuccess?: () => void }
  ) => {
    const currentState = specificState || state;
    
    // Safety lock: DO NOT AUTO-SYNC IF INITIAL CHECK IS PENDING! Let manual overwrites pass to break loops.
    if (!forceOverwrite && (currentState.account?.token || currentState.secretCode || currentState.syncProvider) && !isInitialSyncCheckDone) {
      if (import.meta.env.DEV) console.log(`[Cloud Sync] Blocked background auto-sync before initial sync integrity verified.`);
      return;
    }

    const isGoogleDrive = currentState.syncProvider === 'Google Drive';
    const isWebDav = currentState.syncProvider === 'WebDAV';
    const hasRedisAuth = Boolean(currentState.account?.token && currentState.account?.userId);
    if (!isGoogleDrive && !isWebDav && !hasRedisAuth) return;
    if (isGoogleDrive && !currentState.googleDriveTokens) return;
    if (isWebDav && (!currentState.webdavSettings || !currentState.webdavSettings.url || !currentState.isRedisUnlocked)) return;

    // Prevent overlapping during active verification
    if (isVerifying) return;

    const requestId = ++activeSyncRequestRef.current;
    setIsSyncing(true);
    setSyncError(null);

    // Check cool-down
    if (isCooledDown && Date.now() < cooldownEndRef.current) {
      const remaining = Math.ceil((cooldownEndRef.current - Date.now()) / 1000);
      setSyncError(`Transmissions overtaxed (429). The Astral Archives are cooling down. ${remaining}s left.`);
      setIsSyncing(false);
      return;
    } else if (isCooledDown) {
      setIsCooledDown(false);
    }

    if (!isOnline()) {
      setSyncError("Network unavailable. Please connect to the void to access archives.");
      setIsSyncing(false);
      return;
    }

    try {
      const localIdentity = currentState.deviceNickname || currentState.deviceType;

      let localData: any = {
        state: currentState,
        savedBy: localIdentity, // Metadata to identify the saving device
        savedByDeviceCode: getDeviceCode(), // Unique device identifier
        dungeons: JSON.parse(localStorage.getItem('scholars_dungeon_state_dungeons') || '[]'),
        majorDungeons: JSON.parse(localStorage.getItem('scholars_dungeon_state_major_dungeons') || '[]'),
        lastUpdated: new Date().toISOString()
      };

      const localDataToCompare = stripVolatile({
        state: currentState,
        dungeons: JSON.parse(localStorage.getItem('scholars_dungeon_state_dungeons') || '[]'),
        majorDungeons: JSON.parse(localStorage.getItem('scholars_dungeon_state_major_dungeons') || '[]')
      });

      // Ensure volatile fields are stripped before sync
      localData = stripVolatile(localData);

      if (isWebDav && currentState.webdavSettings) {
        const { url, username, password } = currentState.webdavSettings;
        
        // Ensure parent directory exists for WebDAV (prevent root pollution)
        try {
          const lastSlashIndex = url.lastIndexOf('/');
          if (lastSlashIndex !== -1) {
            const folderUrl = url.substring(0, lastSlashIndex + 1);
            await fetch('/api/webdav/proxy', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ url: folderUrl, username, password, method: 'MKCOL' })
            });
          }
        } catch (e) {
          // Ignore errors, could be folder already exists
          console.warn("WebDAV folder creation check handled:", e);
        }
        
        let oldCloudData = null;
        if (!forceOverwrite) {
          // Check if cloud is newer
          const getResponse = await fetch('/api/webdav/proxy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url, username, password, method: 'GET' })
          });
          
          if (!getResponse.ok) {
            throw new Error(await getResponse.text() || 'Failed to read from WebDAV during pre-check');
          }
          
          if (getResponse.ok) {
            const result = await getResponse.json();
            if (result.data) {
              oldCloudData = result.data;
              const cloudDeviceCode = result.data.savedByDeviceCode;
              const identitiesMatch = cloudDeviceCode ? cloudDeviceCode === getDeviceCode() : (!result.data.savedBy || result.data.savedBy === localIdentity);

              const cloudDataToCompare = stripVolatile({
                state: result.data.state || result.data,
                dungeons: result.data.dungeons || [],
                majorDungeons: result.data.majorDungeons || []
              });

              const cloudFingerprint = getSyncFingerprint(cloudDataToCompare);
              const localFingerprint = getSyncFingerprint(localDataToCompare);
              const cloudTime = new Date(result.data.lastUpdated || (result.data.state && result.data.state.lastUpdated) || 0).getTime();
              const stateLastUpdatedTime = new Date(currentState.lastUpdated || 0).getTime();
              const dirtyTime = options?.localDirtyAt || 0;
              const localTime = Math.max(stateLastUpdatedTime, dirtyTime);

              const isAutoSync = syncMethod === 'Immediate' || syncMethod === 'Interval polling' || syncMethod === 'Visibility API Active' || (currentState.autoSyncMode !== 'manual' && syncMethod !== 'Manual');
              const decision = decideCloudSyncAction({
                localFingerprint,
                cloudFingerprint,
                localTime,
                cloudTime,
                cloudExists: true,
                identitiesMatch,
                forceOverwrite,
                isAutoSync
              });

              if (decision === 'block_cloud_newer' || decision === 'device_mismatch_conflict') {
                if (syncMethod === 'Visibility API Active' || isAutoSync) {
                   console.warn("Cloud sync aborted without modal (auto-sync): " + decision);
                   setIsSyncing(false);
                   return;
                }
                setSyncCheckResult({
                    status: cloudTime > localTime ? 'cloud_newer' : 'local_newer',
                    cloudData: oldCloudData,
                    code: 'WebDAV'
                });
                setIsSyncing(false);
                return;
              }

              // Otherwise continue to write to WebDAV
            }
          }
        }
        
        // Backup WebDAV History (Non-blocking)
        if (oldCloudData && oldCloudData.lastUpdated && oldCloudData.lastUpdated !== localData.lastUpdated) {
           setTimeout(async () => {
             try {
                let historyUrl = url;
                if (historyUrl.endsWith('scholars_dungeon_save.json')) {
                    historyUrl = historyUrl.replace('scholars_dungeon_save.json', '');
                }
                if (!historyUrl.endsWith('/')) historyUrl += '/';
                historyUrl += 'scholars_dungeon_save_history.json';
                
                const historyGet = await fetch('/api/webdav/proxy', {
                  method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ url: historyUrl, username, password, method: 'GET' })
                });
                let historyList = [];
                if (historyGet.ok) {
                  const historyRaw = await historyGet.json();
                  historyList = Array.isArray(historyRaw) ? historyRaw : [];
                }
                historyList.unshift(oldCloudData);
                historyList = historyList.slice(0, 3);
                await fetch('/api/webdav/proxy', {
                  method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ url: historyUrl, username, password, method: 'PUT', body: historyList })
                });
             } catch (err) {
                console.error("Failed to backup WebDAV history", err);
             }
           }, 100);
        }

        // Write to WebDAV
        const payloadText = JSON.stringify({ url, username, password, method: 'PUT', body: localData });
        const payloadSize = new Blob([payloadText]).size;
        
        if (payloadSize > 3.5 * 1024 * 1024) {
          throw new Error("WebDAV sync payload is too large. Please export a backup manually or clear old local cache.");
        }

        const putResponse = await fetch('/api/webdav/proxy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payloadText
        });
        
        if (putResponse.status === 429) {
          setIsCooledDown(true);
          cooldownEndRef.current = Date.now() + 60000;
          throw new Error("Transmissions overtaxed (429). The Astral Archives are cooling down. Please wait 60 seconds.");
        }

        if (!putResponse.ok) {
           throw new Error(await putResponse.text() || 'Failed to sync to WebDAV');
        }
        
        setState(prev => ({ 
          ...prev, 
          lastUpdated: localData.lastUpdated 
        }));
        if (requestId === activeSyncRequestRef.current) {
          setSyncCheckResult(null);
        }
        logSyncEvent(forceOverwrite ? 'force_sync' : 'local_to_cloud', 'WebDAV', 'success', undefined, syncMethod, 'WebDAV');
        options?.onSuccess?.();

      } else if (isGoogleDrive && currentState.googleDriveTokens) {
        const drive = new GoogleDriveAPI(currentState.googleDriveTokens.access_token);
        
        let fileId = currentState.googleDriveFileId || await drive.findSaveFile();
        
        let oldCloudData = null;
        if (fileId && !forceOverwrite) {
          // Check if cloud is newer or identity mismatch
          const cloudData = await drive.readSaveFile(fileId);
          if (cloudData) {
            oldCloudData = cloudData;
            const cloudDeviceCode = cloudData.savedByDeviceCode;
            const identitiesMatch = cloudDeviceCode ? cloudDeviceCode === getDeviceCode() : (!cloudData.savedBy || cloudData.savedBy === localIdentity);

            const cloudDataToCompare = stripVolatile({
              state: cloudData.state || cloudData,
              dungeons: cloudData.dungeons || [],
              majorDungeons: cloudData.majorDungeons || []
            });

            const cloudFingerprint = getSyncFingerprint(cloudDataToCompare);
            const localFingerprint = getSyncFingerprint(localDataToCompare);
            const cloudTime = new Date(cloudData.lastUpdated || (cloudData.state && cloudData.state.lastUpdated) || 0).getTime();
            const stateLastUpdatedTime = new Date(currentState.lastUpdated || 0).getTime();
            const dirtyTime = options?.localDirtyAt || 0;
            const localTime = Math.max(stateLastUpdatedTime, dirtyTime);

            const isAutoSync = syncMethod === 'Immediate' || syncMethod === 'Interval polling' || syncMethod === 'Visibility API Active' || (currentState.autoSyncMode !== 'manual' && syncMethod !== 'Manual');
            const decision = decideCloudSyncAction({
              localFingerprint,
              cloudFingerprint,
              localTime,
              cloudTime,
              cloudExists: true,
              identitiesMatch,
              forceOverwrite,
              isAutoSync
            });

            if (decision === 'block_cloud_newer' || decision === 'device_mismatch_conflict') {
              if (syncMethod === 'Visibility API Active' || isAutoSync) {
                console.warn("Cloud sync aborted without modal (auto-sync): " + decision);
                setIsSyncing(false);
                return;
              }
              setSyncCheckResult({
                  status: cloudTime > localTime ? 'cloud_newer' : 'local_newer', 
                  cloudData,
                  code: 'Google Drive Auth'
              });
              setIsSyncing(false);
              return;
            }

            // Otherwise continue to write to Google Drive
          }
        }

        // Backup Drive History (Non-blocking)
        if (oldCloudData && oldCloudData.lastUpdated && oldCloudData.lastUpdated !== localData.lastUpdated) {
          setTimeout(async () => {
            try {
              const historyId = await drive.findFileByName('scholars_dungeon_save_history.json');
              let historyList = [];
              if (historyId) {
                const historyRaw = await drive.readSaveFile(historyId);
                historyList = Array.isArray(historyRaw) ? historyRaw : [];
              }
              historyList.unshift(oldCloudData);
              historyList = historyList.slice(0, 3);
              if (historyId) {
                await drive.updateSaveFile(historyId, historyList);
              } else {
                await drive.createFileByName('scholars_dungeon_save_history.json', historyList);
              }
            } catch (err) {
              console.error("Failed to backup Drive history", err);
            }
          }, 100);
        }

        if (fileId) {
          await drive.updateSaveFile(fileId, localData);
        } else {
          fileId = await drive.createSaveFile(localData);
        }
        
        setState(prev => ({ 
          ...prev, 
          lastUpdated: localData.lastUpdated,
          googleDriveFileId: fileId 
        }));
        if (requestId === activeSyncRequestRef.current) {
          setSyncCheckResult(null);
        }
        logSyncEvent(forceOverwrite ? 'force_sync' : 'local_to_cloud', 'Google Drive', 'success', undefined, syncMethod, 'Google Drive');
        options?.onSuccess?.();

      } else {
        let backendForceOverwrite = forceOverwrite;
        const activeCode = currentState.account?.userId || currentState.secretCode || 'Account';
        const authHeaders: Record<string, string> = {
          'Content-Type': 'application/json',
          ...(currentState.account?.token ? { Authorization: `Bearer ${currentState.account.token}` } : {})
        };
        // Redis
        if (!forceOverwrite) {
          // Fetch first to check identity
          const getResponse = await fetch('/api/sync/', {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({ secretCode: currentState.secretCode })
          });
          
          if (getResponse.status === 429) {
            setIsCooledDown(true);
            cooldownEndRef.current = Date.now() + 60000;
            throw new Error("Transmissions overtaxed (429). The Astral Archives are cooling down. Please wait 60 seconds.");
          }

          if (!getResponse.ok) {
            throw new Error(await getResponse.text() || 'Failed to read from Redis during pre-check');
          }

          if (getResponse.ok) {
            const data = await getResponse.json();
            if (data.cloudData) {
              const cloudDeviceCode = data.cloudData.savedByDeviceCode;
              const identitiesMatch = cloudDeviceCode ? cloudDeviceCode === getDeviceCode() : (!data.cloudData.savedBy || data.cloudData.savedBy === localIdentity);

              const cloudDataToCompare = stripVolatile({
                state: data.cloudData.state || data.cloudData,
                dungeons: data.cloudData.dungeons || [],
                majorDungeons: data.cloudData.majorDungeons || []
              });

              const cloudFingerprint = getSyncFingerprint(cloudDataToCompare);
              const localFingerprint = getSyncFingerprint(localDataToCompare);
              const cloudTime = new Date(data.cloudData.lastUpdated || (data.cloudData.state && data.cloudData.state.lastUpdated) || 0).getTime();
              const stateLastUpdatedTime = new Date(currentState.lastUpdated || 0).getTime();
              const dirtyTime = options?.localDirtyAt || 0;
              const localTime = Math.max(stateLastUpdatedTime, dirtyTime);

              const isAutoSync = syncMethod === 'Immediate' || syncMethod === 'Interval polling' || syncMethod === 'Visibility API Active' || (currentState.autoSyncMode !== 'manual' && syncMethod !== 'Manual');
              const decision = decideCloudSyncAction({
                localFingerprint,
                cloudFingerprint,
                localTime,
                cloudTime,
                cloudExists: true,
                identitiesMatch,
                forceOverwrite,
                isAutoSync
              });

              if (decision === 'block_cloud_newer' || decision === 'device_mismatch_conflict') {
                if (syncMethod === 'Visibility API Active' || isAutoSync) {
                   console.warn("Cloud sync aborted without modal (auto-sync): " + decision);
                   setIsSyncing(false);
                   return;
                }
                setSyncCheckResult({
                  status: cloudTime > localTime ? 'cloud_newer' : 'local_newer', // Conflict
                  cloudData: data.cloudData,
                  code: activeCode
                });
                setIsSyncing(false);
                return;
              }

              if (decision === 'silent_upload') {
                 backendForceOverwrite = true;
              }
              // Otherwise continue to write to Redis
            }
          }
        }

        const payload = {
          secretCode: currentState.secretCode,
          localData,
          forceOverwrite: backendForceOverwrite
        };

        const response = await fetch('/api/sync/', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify(payload)
        });

        if (response.status === 429) {
          setIsCooledDown(true);
          cooldownEndRef.current = Date.now() + 60000; // 60s cooldown
          throw new Error("Transmissions overtaxed (429). The Astral Archives are cooling down. Please wait 60 seconds.");
        }

        const contentType = response.headers.get('content-type');
        if (!contentType || !contentType.includes('application/json')) {
          await response.text();
          throw new Error(`Server returned non-JSON response (${response.status}).`);
        }

        const data = await response.json();

        if (response.status === 409) {
          if (requestId === activeSyncRequestRef.current) {
            setSyncCheckResult({
              status: 'cloud_newer',
              cloudData: data.cloudData,
              code: activeCode
            });
          }
        } else if (!response.ok) {
          throw new Error(data.error || 'Failed to sync');
        } else {
          setState(prev => ({ ...prev, lastUpdated: data.cloudData.lastUpdated }));
          if (requestId === activeSyncRequestRef.current) {
            setSyncCheckResult(null);
          }
          logSyncEvent(forceOverwrite ? 'force_sync' : 'local_to_cloud', activeCode, 'success', undefined, syncMethod, 'Redis');
          options?.onSuccess?.();
        }
      }
    } catch (err: any) {
      if (requestId === activeSyncRequestRef.current) {
        setSyncError(err.message);
        const prov = currentState.syncProvider || 'Redis';
        const code = prov === 'WebDAV' ? 'WebDAV' : (prov === 'Google Drive' ? 'Google Drive' : (currentState.account?.userId || currentState.secretCode || 'Unknown'));
        logSyncEvent(forceOverwrite ? 'force_sync' : 'local_to_cloud', code, 'failed', err.message, syncMethod, prov);
      }
    } finally {
      setIsSyncing(false);
    }
  }, [state, setState, logSyncEvent, isVerifying, stripVolatile, isInitialSyncCheckDone, isCooledDown, isSyncing]);

  const resolveConflict = useCallback(async (useCloud: boolean) => {
    if (!syncCheckResult) return;

    // Cancel anything still in flight. checkNewer pauses ~1.2s before writing
    // syncCheckResult; without bumping the request id, that pending timer fires
    // after this handler has already cleared the result and re-opens the very
    // comparison the user just dismissed.
    activeCheckRequestRef.current++;
    activeSyncRequestRef.current++;

    setIsSyncing(true);
    try {
      if (useCloud && syncCheckResult.cloudData) {
        if (syncCheckResult.cloudData.fullLocalStorage) {
          Object.keys(syncCheckResult.cloudData.fullLocalStorage).forEach(key => {
            // Avoid overwriting specific local settings in localStorage if they already exist
            if (key === 'scholars_dungeon_state') {
                const cloudStateRaw = syncCheckResult.cloudData.fullLocalStorage[key];
                const cloudState = JSON.parse(cloudStateRaw);
                const localStateRaw = localStorage.getItem('scholars_dungeon_state');
                const localState = localStateRaw ? JSON.parse(localStateRaw) : state;
                
                const mergedState = {
                    ...cloudState,
                    // Preserve local identity/sync settings
                    account: localState.account || state.account,
                    deviceNickname: localState.deviceNickname || cloudState.deviceNickname,
                    deviceCode: cloudState.deviceCode || syncCheckResult.cloudData.savedByDeviceCode || getDeviceCode(),
                    secretCode: localState.secretCode || cloudState.secretCode,
                    syncProvider: localState.syncProvider || cloudState.syncProvider,
                    googleDriveTokens: localState.googleDriveTokens || cloudState.googleDriveTokens,
                    googleDriveFileId: localState.googleDriveFileId || cloudState.googleDriveFileId,
                    webdavSettings: localState.webdavSettings || cloudState.webdavSettings,
                    isGoogleDriveUnlocked: localState.isGoogleDriveUnlocked || cloudState.isGoogleDriveUnlocked,
                    isRedisUnlocked: localState.isRedisUnlocked || cloudState.isRedisUnlocked,
                    // Model keys never travel with the save (see stripVolatile), so the
                    // cloud copy is empty for them. Without this line restoring a save
                    // would wipe the key on the very device that owns it. The cloud
                    // fallback only matters for saves written before keys were stripped.
                    sageApiKey: localState.sageApiKey || cloudState.sageApiKey,
                    sageModels: localState.sageModels || cloudState.sageModels
                };
                localStorage.setItem(key, JSON.stringify(mergedState));
            } else if (key !== 'scholars_dungeon_device_code') {
                localStorage.setItem(key, syncCheckResult.cloudData.fullLocalStorage[key]);
            }
          });
        } else {
          localStorage.setItem('scholars_dungeon_state', JSON.stringify({
              ...syncCheckResult.cloudData.state,
              account: state.account,
              deviceNickname: state.deviceNickname || syncCheckResult.cloudData.state.deviceNickname,
              deviceCode: syncCheckResult.cloudData.state.deviceCode || syncCheckResult.cloudData.savedByDeviceCode || getDeviceCode(),
              secretCode: state.secretCode || syncCheckResult.cloudData.state.secretCode,
              syncProvider: state.syncProvider || syncCheckResult.cloudData.state.syncProvider,
              googleDriveTokens: state.googleDriveTokens || syncCheckResult.cloudData.state.googleDriveTokens,
              webdavSettings: state.webdavSettings || syncCheckResult.cloudData.state.webdavSettings,
              // See the note on the fullLocalStorage branch above.
              sageApiKey: state.sageApiKey || syncCheckResult.cloudData.state.sageApiKey,
              sageModels: state.sageModels || syncCheckResult.cloudData.state.sageModels
          }));
          localStorage.setItem('scholars_dungeon_state_dungeons', JSON.stringify(syncCheckResult.cloudData.dungeons));
          localStorage.setItem('scholars_dungeon_state_major_dungeons', JSON.stringify(syncCheckResult.cloudData.majorDungeons));
        }

        const isSpecialCode = syncCheckResult.code === 'WebDAV' || syncCheckResult.code === 'GoogleDrive' || syncCheckResult.code === 'GoogleDriveAuth' || syncCheckResult.code.startsWith('usr_') || syncCheckResult.code === 'Account';
        const mergedState = {
            ...syncCheckResult.cloudData.state,
            account: state.account,
            deviceNickname: state.deviceNickname || syncCheckResult.cloudData.state.deviceNickname,
            deviceCode: syncCheckResult.cloudData.state.deviceCode || syncCheckResult.cloudData.savedByDeviceCode || getDeviceCode(),
            secretCode: !isSpecialCode
                ? syncCheckResult.code 
                : (state.secretCode || syncCheckResult.cloudData.state.secretCode),
            syncProvider: syncCheckResult.code === 'WebDAV' 
                ? 'WebDAV' 
                : (syncCheckResult.code === 'GoogleDrive' || syncCheckResult.code === 'GoogleDriveAuth') 
                    ? 'Google Drive' 
                    : 'Redis',
            googleDriveTokens: state.googleDriveTokens || syncCheckResult.cloudData.state.googleDriveTokens,
            googleDriveFileId: state.googleDriveFileId || syncCheckResult.cloudData.state.googleDriveFileId,
            webdavSettings: state.webdavSettings || syncCheckResult.cloudData.state.webdavSettings,
            isGoogleDriveUnlocked: state.isGoogleDriveUnlocked || syncCheckResult.cloudData.state.isGoogleDriveUnlocked,
            isRedisUnlocked: state.isRedisUnlocked || syncCheckResult.cloudData.state.isRedisUnlocked,
            // See the note on the fullLocalStorage branch above.
            sageApiKey: state.sageApiKey || syncCheckResult.cloudData.state.sageApiKey,
            sageModels: state.sageModels || syncCheckResult.cloudData.state.sageModels
        };

        // Deliberately NOT copying cloudData.deviceCode into local storage here.
        // The device code is this browser's identity; overwriting it made Chrome
        // and Edge share one code after either of them restored a cloud save,
        // which then made conflict detection believe both browsers were the same
        // device and let one silently clobber the other's save.

        setState(mergedState);
        setDungeons(syncCheckResult.cloudData.dungeons);
        setMajorDungeons(syncCheckResult.cloudData.majorDungeons);
        
        logSyncEvent('cloud_to_local', syncCheckResult.code, 'success');

        await syncToCloud(true, mergedState, 'Immediate');
      } else if (!useCloud) {
        const isSpecialCode = syncCheckResult.code === 'WebDAV' || syncCheckResult.code === 'GoogleDrive' || syncCheckResult.code === 'GoogleDriveAuth' || syncCheckResult.code.startsWith('usr_') || syncCheckResult.code === 'Account';
        const newSecretCode = isSpecialCode ? state.secretCode : syncCheckResult.code;
        const newSyncProvider = syncCheckResult.code === 'WebDAV' ? 'WebDAV' : (syncCheckResult.code === 'GoogleDrive' || syncCheckResult.code === 'GoogleDriveAuth' ? 'Google Drive' : 'Redis');
        
        setState(prev => ({ 
          ...prev, 
          secretCode: newSecretCode,
          syncProvider: newSyncProvider
        }));
        await syncToCloud(true, { ...state, secretCode: newSecretCode, syncProvider: newSyncProvider }, 'Manual');
      }
      setSyncCheckResult(null);
      setIsInitialSyncCheckDone(true);
      // Give the state writes above time to settle before any automatic check.
      suppressAutoCheckUntilRef.current = Date.now() + 8000;
    } finally {
      setIsSyncing(false);
    }
  }, [syncCheckResult, setState, setDungeons, setMajorDungeons, syncToCloud, state, logSyncEvent]);

  const fetchFromCloud = useCallback(async (code: string) => {
    const requestId = ++activeSyncRequestRef.current;
    setIsSyncing(true);
    setSyncError(null);

    // Check cool-down
    if (isCooledDown && Date.now() < cooldownEndRef.current) {
      const remaining = Math.ceil((cooldownEndRef.current - Date.now()) / 1000);
      setSyncError(`Transmissions overtaxed (429). The Astral Archives are cooling down. ${remaining}s left.`);
      setIsSyncing(false);
      return;
    } else if (isCooledDown) {
      setIsCooledDown(false);
    }

    setIsVerifying(false);
    setSyncCheckResult(null);

    if (!isOnline()) {
      setSyncError("Network unavailable. Please connect to the void to access archives.");
      setIsSyncing(false);
      return;
    }

    try {
      let cloudDataToProcess: any = null;

      if (code === 'GoogleDrive' && state.googleDriveTokens) {
        const drive = new GoogleDriveAPI(state.googleDriveTokens.access_token);
        const fileId = state.googleDriveFileId || await drive.findSaveFile();
        if (fileId) {
           cloudDataToProcess = await drive.readSaveFile(fileId);
        }
      } else if (code === 'WebDAV' && state.webdavSettings) {
        const { url, username, password } = state.webdavSettings;
        const response = await fetch('/api/webdav/proxy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url, username, password, method: 'GET' })
        });
        if (response.ok) {
            const result = await response.json();
            if (!result.is404 && result.data) {
                cloudDataToProcess = result.data;
            }
        }
      } else {
        // Redis
        const response = await fetch('/api/sync/', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(state.account?.token ? { Authorization: `Bearer ${state.account.token}` } : {})
          },
          body: JSON.stringify({ secretCode: code })
        });

        if (response.status === 429) {
          setIsCooledDown(true);
          cooldownEndRef.current = Date.now() + 60000;
          throw new Error("Transmissions overtaxed (429). The Astral Archives are cooling down. Please wait 60 seconds.");
        }

        const contentType = response.headers.get('content-type');
        if (!contentType || !contentType.includes('application/json')) {
          const text = await response.text();
          console.error('Non-JSON response received:', text);
          throw new Error(`Server returned non-JSON response (${response.status}).`);
        }

        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'Failed to fetch from cloud');
        }
        cloudDataToProcess = data.cloudData;
      }

      // Check if request is still active
      if (requestId !== activeSyncRequestRef.current) return;

      // ENTER VERIFICATION PHASE
      setIsVerifying(true);
      await delay(1500); // Artificial delay to simulate thorough checking
      
      // Check again after delay
      if (requestId !== activeSyncRequestRef.current) return;

      if (cloudDataToProcess) {
        logSyncEvent('login', code, 'success', undefined, 'Manual');
        const cloudTime = new Date(cloudDataToProcess.lastUpdated || (cloudDataToProcess.state && cloudDataToProcess.state.lastUpdated) || 0).getTime();
        const localTime = new Date(state.lastUpdated || 0).getTime();

        const localDataToCompare = stripVolatile({
          state: state,
          dungeons: JSON.parse(localStorage.getItem('scholars_dungeon_state_dungeons') || '[]'),
          majorDungeons: JSON.parse(localStorage.getItem('scholars_dungeon_state_major_dungeons') || '[]')
        });
        
        const cloudDataToCompare = stripVolatile({
          state: cloudDataToProcess.state,
          dungeons: cloudDataToProcess.dungeons || [],
          majorDungeons: cloudDataToProcess.majorDungeons || []
        });

        const localIdentity = state.deviceNickname || state.deviceType;
        const cloudDeviceCode = cloudDataToProcess.savedByDeviceCode;
        const identitiesMatch = cloudDeviceCode ? cloudDeviceCode === getDeviceCode() : (!cloudDataToProcess.savedBy || cloudDataToProcess.savedBy === localIdentity);

        const localFingerprint = getSyncFingerprint(localDataToCompare);
        const cloudFingerprint = getSyncFingerprint(cloudDataToCompare);

        const decision = decideCloudSyncAction({
          localFingerprint,
          cloudFingerprint,
          localTime,
          cloudTime,
          cloudExists: true,
          identitiesMatch,
          forceOverwrite: false // it's just check
        });

        if (decision === 'silent_upload') {
          const isSpecialCode = code === 'WebDAV' || code === 'GoogleDrive' || code === 'GoogleDriveAuth' || code.startsWith('usr_') || code === 'Account';
          setState(prev => ({ 
            ...prev, 
            lastUpdated: cloudDataToProcess.lastUpdated, 
            secretCode: !isSpecialCode ? code : prev.secretCode,
            syncProvider: (code === 'WebDAV') ? 'WebDAV' : ((code === 'GoogleDrive' || code === 'GoogleDriveAuth') ? 'Google Drive' : 'Redis')
          }));
          setSyncCheckResult(null);
          setIsVerifying(false); 
          return;
        }

        if (decision === 'block_cloud_newer' || decision === 'device_mismatch_conflict') {
          setSyncCheckResult({ status: cloudTime > localTime ? 'cloud_newer' : 'local_newer', cloudData: cloudDataToProcess, code });
        } else {
          // fetchFromCloud is always user-initiated, thus we can show local_newer
          setSyncCheckResult({ status: 'local_newer', cloudData: cloudDataToProcess, code });
        }
      } else {
        logSyncEvent('login', code, 'success', undefined, 'Manual');
        setSyncCheckResult({ status: 'no_save', code });
      }
    } catch (err: any) {
      if (requestId === activeSyncRequestRef.current) {
        setSyncError(err.message);
        logSyncEvent('login', code, 'failed', err.message, 'Manual');
      }
    } finally {
      if (requestId === activeSyncRequestRef.current) {
        setIsSyncing(false);
        setIsVerifying(false);
      }
    }
  }, [state, logSyncEvent, stripVolatile, setState, isCooledDown, isInitialSyncCheckDone, isSyncing, isVerifying]);

  /**
   * @param forceModal ask for the comparison even when the caller is not the
   *   user, so conflicts are surfaced instead of resolved silently.
   * @param isStartup this is the launch check; closes the gate that holds
   *   auto-upload back until the cloud copy has been looked at once.
   * @param onUpToDate the cloud copy already matches this device, so nothing is
   *   pending. Lets the caller drop a stale "unsynced" flag that survived a
   *   previous session because the upload that would have cleared it never
   *   reported back (it fired on tab close and was cut off).
   */
  const checkCloudSync = useCallback(async (forceModal = false, isStartup = false, onUpToDate?: () => void) => {
    // A conflict was just resolved; don't immediately re-open the comparison.
    // Explicit user actions (forceModal) still go through.
    if (!forceModal && Date.now() < suppressAutoCheckUntilRef.current) return;

    const isGoogleDrive = state.syncProvider === 'Google Drive';
    const isWebDav = state.syncProvider === 'WebDAV';
    const hasRedisAuth = Boolean(state.account?.token && state.account?.userId);

    if (!isGoogleDrive && !isWebDav && !hasRedisAuth) {
      // Nothing to check against: the gate has to open anyway, or Start of the
      // Day would wait on a check that is never going to run.
      if (isStartup) setIsInitialSyncCheckDone(true);
      return;
    }
    if (isGoogleDrive && !state.googleDriveTokens) {
      if (isStartup) setIsInitialSyncCheckDone(true);
      return;
    }
    if (isWebDav && (!state.webdavSettings || !state.webdavSettings.url || !state.isRedisUnlocked)) {
      if (isStartup) setIsInitialSyncCheckDone(true);
      return;
    }

    // Prevent overlapping sync operations
    if (isSyncing || isVerifying) return;

    const requestId = ++activeCheckRequestRef.current;
    setIsSyncing(true);
    setSyncError(null);

    // Check cool-down
    if (isCooledDown && Date.now() < cooldownEndRef.current) {
      const remaining = Math.ceil((cooldownEndRef.current - Date.now()) / 1000);
      setSyncError(`Transmissions overtaxed (429). The Astral Archives are cooling down. ${remaining}s left.`);
      setIsSyncing(false);
      return;
    } else if (isCooledDown) {
      setIsCooledDown(false);
    }

    setIsVerifying(false);

    if (!isOnline()) {
      // For silent checks, we might want to be less intrusive, but the user requested a reminder.
      setSyncError("Network unavailable. Please connect to the void to access archives.");
      setIsSyncing(false);
      // A check that cannot run has still concluded. Without this the launch
      // gate stayed closed until the next online visit.
      if (isStartup) setIsInitialSyncCheckDone(true);
      return;
    }

    const checkNewer = async (data: any, code: string) => {
        if (!data) {
            if (forceModal) setSyncCheckResult({ status: 'no_save', code });
            if (isStartup) setIsInitialSyncCheckDone(true);
            return;
        }
        
        const cloudTime = new Date(data.lastUpdated || (data.state && data.state.lastUpdated) || 0).getTime();
        const localTime = new Date(state.lastUpdated || 0).getTime();

        const localDataToCompare = stripVolatile({
          state: state,
          dungeons: JSON.parse(localStorage.getItem('scholars_dungeon_state_dungeons') || '[]'),
          majorDungeons: JSON.parse(localStorage.getItem('scholars_dungeon_state_major_dungeons') || '[]')
        });
        
        const cloudDataToCompare = stripVolatile({
          state: data.state,
          dungeons: data.dungeons || [],
          majorDungeons: data.majorDungeons || []
        });

        const localIdentity = state.deviceNickname || state.deviceType;
        const cloudDeviceCode = data.savedByDeviceCode;
        const identitiesMatch = cloudDeviceCode ? cloudDeviceCode === getDeviceCode() : (!data.savedBy || data.savedBy === localIdentity);

        const localFingerprint = getSyncFingerprint(localDataToCompare);
        const cloudFingerprint = getSyncFingerprint(cloudDataToCompare);

        const decision = decideCloudSyncAction({
          localFingerprint,
          cloudFingerprint,
          localTime,
          cloudTime,
          cloudExists: true,
          identitiesMatch,
          forceOverwrite: false // it's just check
        });

        // If exact data match, we can silently refresh local identity by not showing modal
        // Identical data means there is nothing to choose between, so never show
        // the comparison - not even when the caller asked to force the modal.
        // Comparing two equal saves and being asked "which record to keep" is
        // meaningless, and it used to reappear right after the user resolved a
        // conflict because the resolved state matched the cloud copy exactly.
        if (localFingerprint === cloudFingerprint) {
          const isSpecialCode = code === 'WebDAV' || code === 'GoogleDrive' || code === 'GoogleDriveAuth' || code.startsWith('usr_') || code === 'Account';
          setState(prev => ({ 
            ...prev, 
            lastUpdated: data.lastUpdated || (data.state && data.state.lastUpdated), 
            secretCode: !isSpecialCode ? code : prev.secretCode,
            syncProvider: (code === 'WebDAV') ? 'WebDAV' : ((code === 'GoogleDrive' || code === 'GoogleDriveAuth') ? 'Google Drive' : 'Redis')
          }));
          setSyncCheckResult(null);
          setIsVerifying(false);
          setIsSyncing(false);
          onUpToDate?.();
          if (isStartup || !forceModal) setIsInitialSyncCheckDone(true);
          return;
        }

        // ENTER VERIFICATION PHASE ONLY FOR CONFLICTS
        setIsVerifying(true);
        await delay(1200); // Artificial delay to simulate thorough checking

        if (requestId !== activeCheckRequestRef.current) return;

        if (decision === 'block_cloud_newer' || decision === 'device_mismatch_conflict') {
          // If silent check (!forceModal) and same device (identitiesMatch), do not interrupt the user with a modal!
          if (!forceModal && identitiesMatch) {
            setSyncCheckResult(null);
            setIsVerifying(false);
            setIsSyncing(false);
            if (isStartup || !forceModal) setIsInitialSyncCheckDone(true);
            return;
          }
          setSyncCheckResult({ status: cloudTime > localTime ? 'cloud_newer' : 'local_newer', cloudData: data, code });
        } else if (forceModal) {
          setSyncCheckResult({ status: 'local_newer', cloudData: data, code });
        } else {
          setSyncCheckResult(null);
          setIsVerifying(false);
          setIsSyncing(false);
          if (isStartup || !forceModal) setIsInitialSyncCheckDone(true);
        }
    };

    try {
      if (isWebDav && state.webdavSettings) {
        const { url, username, password } = state.webdavSettings;
        const response = await fetch('/api/webdav/proxy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url, username, password, method: 'GET' })
        });
        if (response.ok) {
            const result = await response.json();
            if (result.is404 || !result.data) {
                if (forceModal) setSyncCheckResult({ status: 'no_save', code: 'WebDAV' });
                if (isStartup || !forceModal) setIsInitialSyncCheckDone(true);
            } else {
                await checkNewer(result.data, 'WebDAV');
            }
        } else {
            throw new Error(await response.text() || 'Failed to fetch from WebDAV');
        }
      } else if (isGoogleDrive && state.googleDriveTokens) {
        const drive = new GoogleDriveAPI(state.googleDriveTokens.access_token);
        const fileId = state.googleDriveFileId || await drive.findSaveFile();
        if (fileId) {
            const result = await drive.readSaveFile(fileId);
            await checkNewer(result, 'GoogleDrive');
        } else {
            if (forceModal) setSyncCheckResult({ status: 'no_save', code: 'GoogleDrive' });
            if (isStartup || !forceModal) setIsInitialSyncCheckDone(true);
        }
      } else if (state.account?.token && state.account?.userId) {
        // Scholar Passport Redis Sync
        const activeCode = state.account.userId;
        const response = await fetch('/api/sync/', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(state.account?.token ? { Authorization: `Bearer ${state.account.token}` } : {})
            },
            body: JSON.stringify({ secretCode: state.secretCode })
        });

        if (response.status === 429) {
          setIsCooledDown(true);
          cooldownEndRef.current = Date.now() + 60000;
          throw new Error("Transmissions overtaxed (429). The Astral Archives are cooling down. Please wait 60 seconds.");
        }

        const contentType = response.headers.get('content-type');
        if (!contentType || !contentType.includes('application/json')) {
            throw new Error(`Server returned non-JSON response (${response.status}).`);
        }
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.error || 'Failed to fetch from cloud');
        }
        if (data.cloudData) {
            await checkNewer(data.cloudData, activeCode);
        } else {
            if (forceModal) setSyncCheckResult({ status: 'no_save', code: activeCode });
            if (isStartup || !forceModal) setIsInitialSyncCheckDone(true);
        }
      }
    } catch (err: any) {
      setSyncError(err.message);
      // The check is over even though it failed; leaving the gate shut would
      // hold Start of the Day hostage to a server that is not answering.
      if (isStartup) setIsInitialSyncCheckDone(true);
      const prov = state.syncProvider || 'Redis';
      const code = prov === 'WebDAV' ? 'WebDAV' : (prov === 'Google Drive' ? 'Google Drive' : (state.account?.userId || state.secretCode || 'Unknown'));
      logSyncEvent('force_sync', code, 'failed', err.message, 'Manual', prov);
    } finally {
      if (requestId === activeCheckRequestRef.current) {
        setIsSyncing(false);
        setIsVerifying(false);
      }
    }
  }, [state, logSyncEvent, setState, stripVolatile, isSyncing, isVerifying, isCooledDown, isInitialSyncCheckDone]);

  const unbindFromCloud = useCallback(() => {
    activeSyncRequestRef.current++; // Invalidate any pending sync requests
    activeCheckRequestRef.current++; // Invalidate any pending check requests
    const provider = state.syncProvider || 'Redis';
    const code = state.account?.userId || state.secretCode || (provider === 'Google Drive' ? 'Google' : 'WebDAV');
    logSyncEvent('unbind_local', code, 'success', undefined, 'Manual', provider);
    
    // Clear ephemeral sync states
    setSyncCheckResult(null);
    setSyncError(null);
    setIsSyncing(false);
    setIsVerifying(false);
    setIsInitialSyncCheckDone(true);
    
    // Reminders belong to the account, so there is nothing to cancel once the
    // session is gone.
    if (state.account?.token && state.pushEnabled) {
      fetch('/api/push/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(state.account?.token ? { Authorization: `Bearer ${state.account.token}` } : {})
        },
        body: JSON.stringify({ subscription: null })
      }).catch(err => console.debug("Push cancel skipped or failed:", err));
    }

    setState(prev => {
      const newState = { ...prev };
      delete newState.secretCode;
      delete newState.syncProvider;
      delete newState.googleDriveTokens;
      delete newState.googleDriveFileId;
      delete newState.webdavSettings;
      newState.pushEnabled = false;
      return newState;
    });
  }, [setState, state.account, state.secretCode, state.syncProvider, state.pushEnabled, logSyncEvent]);

  const deleteCloudData = useCallback(async () => {
    if (!state.account?.token && !state.secretCode) return;
    const code = state.account?.userId || state.secretCode || 'Account';
    setIsSyncing(true);
    setSyncError(null);
    try {
      const response = await fetch('/api/sync/', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(state.account?.token ? { Authorization: `Bearer ${state.account.token}` } : {})
        },
        body: JSON.stringify({ secretCode: state.secretCode })
      });

      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        const text = await response.text();
        console.error('Non-JSON response received:', text);
        throw new Error(`Server returned non-JSON response (${response.status}).`);
      }

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to delete cloud data');
      }
      logSyncEvent('delete_cloud', code, 'success', undefined, 'Manual');
      unbindFromCloud();
    } catch (err: any) {
      setSyncError(err.message);
      logSyncEvent('delete_cloud', code, 'failed', err.message, 'Manual');
    } finally {
      setIsSyncing(false);
    }
  }, [state.account, state.secretCode, unbindFromCloud, logSyncEvent]);

  return {
    isSyncing,
    isVerifying,
    syncError,
    setSyncError,
    syncCheckResult,
    setSyncCheckResult,
    syncToCloud,
    resolveConflict,
    fetchFromCloud,
    unbindFromCloud,
    deleteCloudData,
    logSyncEvent,
    checkCloudSync,
    setIsSyncing,
    setIsVerifying,
    isInitialSyncCheckDone
  };
}

const isOnline = () => {
  return typeof navigator !== 'undefined' && navigator.onLine;
};
