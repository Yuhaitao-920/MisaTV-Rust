use tauri::{AppHandle, command, Runtime};

use crate::{EmptyRequest, LoadFileRequest, MpvExt, Result, SeekRequest, SetRateRequest, SetVolumeRequest};

#[command]
pub(crate) fn create<R: Runtime>(app: AppHandle<R>, payload: EmptyRequest) -> Result<()> {
    app.mpv().create(payload)
}

#[command]
pub(crate) fn load_file<R: Runtime>(app: AppHandle<R>, payload: LoadFileRequest) -> Result<()> {
    app.mpv().load_file(payload)
}

#[command]
pub(crate) fn play<R: Runtime>(app: AppHandle<R>, payload: EmptyRequest) -> Result<()> {
    app.mpv().play(payload)
}

#[command]
pub(crate) fn pause<R: Runtime>(app: AppHandle<R>, payload: EmptyRequest) -> Result<()> {
    app.mpv().pause(payload)
}

#[command]
pub(crate) fn seek<R: Runtime>(app: AppHandle<R>, payload: SeekRequest) -> Result<()> {
    app.mpv().seek(payload)
}

#[command]
pub(crate) fn set_rate<R: Runtime>(app: AppHandle<R>, payload: SetRateRequest) -> Result<()> {
    app.mpv().set_rate(payload)
}

#[command]
pub(crate) fn set_volume<R: Runtime>(app: AppHandle<R>, payload: SetVolumeRequest) -> Result<()> {
    app.mpv().set_volume(payload)
}

#[command]
pub(crate) fn destroy<R: Runtime>(app: AppHandle<R>, payload: EmptyRequest) -> Result<()> {
    app.mpv().destroy(payload)
}
