// One CSS string injected at mount — matches the sibling remotes (lang).
export const CSS = `
.disc-app { font: 13px/1.45 system-ui, sans-serif; color: #e6e8ee; background: #14171f;
  min-height: 100%; display: flex; flex-direction: column; }
.disc-app header { display: flex; align-items: center; gap: 10px; padding: 8px 10px;
  border-bottom: 1px solid #262b38; position: sticky; top: 0; background: #14171f; z-index: 5; }
.disc-app h1 { font-size: 15px; margin: 0 6px 0 0; letter-spacing: .5px; }
.disc-app nav { display: flex; gap: 4px; }
.disc-app nav button { background: #1d2230; color: #aab2c5; border: 1px solid #2a3040;
  border-radius: 6px; padding: 4px 10px; cursor: pointer; }
.disc-app nav button.on { background: #31405e; color: #fff; border-color: #3d4f75; }

.dropzone { flex: 1; margin: 10px; border: 2px dashed #333b4f; border-radius: 10px;
  padding: 10px; display: flex; flex-direction: column; gap: 8px; min-height: 200px;
  transition: border-color .15s, background .15s; }
.dropzone.drag { border-color: #5b8cff; background: #1a2236; }
.dz-empty { margin: auto; text-align: center; color: #8a93a8; }
.dz-big { font-size: 34px; }
.hint { color: #78819a; font-size: 11px; }

.card { background: #1b202c; border: 1px solid #2a3143; border-radius: 8px; padding: 8px;
  display: flex; flex-direction: column; gap: 6px; }
.card.st-done { border-color: #2c5a3a; }
.card.st-error { border-color: #6a2c2c; }
.card.st-uploading { opacity: .6; }
.card-head { display: flex; align-items: center; gap: 6px; }
.card-head .icon { font-size: 16px; }
.card-head .name { flex: 1; background: #141824; border: 1px solid #2a3143; color: #e6e8ee;
  border-radius: 5px; padding: 3px 6px; min-width: 0; }
.card-meta .url { color: #78819a; font-size: 11px; word-break: break-all; }
.card-row { display: flex; gap: 6px; flex-wrap: wrap; }
.card-row label { display: flex; flex-direction: column; font-size: 10px; color: #78819a; gap: 2px; }
.card-row select, .card-row input { background: #141824; color: #e6e8ee; border: 1px solid #2a3143;
  border-radius: 5px; padding: 3px 5px; }
.card-result { color: #6fd694; font-size: 12px; }
.card-error { color: #e07a7a; font-size: 12px; word-break: break-all; }

button.primary { background: #3457d5; color: #fff; border: none; border-radius: 7px;
  padding: 8px 12px; cursor: pointer; font-weight: 600; }
button.primary:disabled { opacity: .5; }
button.ghost { background: none; border: none; color: #78819a; cursor: pointer; font-size: 13px; }
button.ghost:hover { color: #e6e8ee; }

.settings { display: flex; flex-direction: column; gap: 10px; padding: 12px; }
.settings label { display: flex; flex-direction: column; gap: 4px; color: #aab2c5; font-size: 12px; }
.settings input { background: #141824; border: 1px solid #2a3143; color: #e6e8ee;
  border-radius: 6px; padding: 6px 8px; }

.files { padding: 10px; display: flex; flex-direction: column; gap: 6px; }
.fbar { display: flex; align-items: center; gap: 8px; }
.fbar select { background: #141824; color: #e6e8ee; border: 1px solid #2a3143; border-radius: 6px; padding: 4px 6px; }
.frow { display: flex; gap: 8px; align-items: center; background: #1b202c; border: 1px solid #2a3143;
  border-radius: 8px; padding: 7px 9px; flex-wrap: wrap; }
.frow .icon { font-size: 16px; }
.fmain { flex: 1 1 140px; min-width: 0; display: flex; flex-direction: column; }
.fname { color: #9db8ff; text-decoration: none; white-space: nowrap; overflow: hidden;
  text-overflow: ellipsis; }
.fname:hover { text-decoration: underline; }
.fmeta { color: #78819a; font-size: 11px; }
.facts { display: flex; gap: 4px; align-items: center; flex-wrap: wrap; }
.facts select { background: #141824; color: #e6e8ee; border: 1px solid #2a3143; border-radius: 5px;
  padding: 3px 4px; font-size: 11px; max-width: 110px; }
.facts button { background: #232a3b; color: #aab2c5; border: 1px solid #2a3143; border-radius: 5px;
  padding: 3px 8px; cursor: pointer; font-size: 11px; }
.facts button:disabled { opacity: .4; cursor: default; }
`;
