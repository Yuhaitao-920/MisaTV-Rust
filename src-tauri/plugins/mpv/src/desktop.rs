use tauri::{plugin::PluginApi, AppHandle, Runtime};

use crate::{
    EmptyRequest, Error, GetPropertyRequest, LoadFileRequest, OrientationRequest, PlaybackState,
    PropertyResult, Result, ScreenshotResult, SeekRequest, SetPropertyRequest, SetRateRequest,
    SetVolumeRequest, SubtitleRequest, TracksResult,
};

pub fn init<R: Runtime, C: serde::de::DeserializeOwned>(
    _app: &AppHandle<R>,
    _api: PluginApi<R, C>,
) -> Result<Mpv<R>> {
    Ok(Mpv(std::marker::PhantomData))
}

/// 桌面端仅作为调试占位；真正的视频输出在 Android 插件中。
pub struct Mpv<R: Runtime>(std::marker::PhantomData<fn() -> R>);

impl<R: Runtime> Mpv<R> {
    pub fn create(&self, _: EmptyRequest) -> Result<()> { Err(Error::Unsupported) }
    pub fn load_file(&self, _: LoadFileRequest) -> Result<()> { Err(Error::Unsupported) }
    pub fn play(&self, _: EmptyRequest) -> Result<()> { Err(Error::Unsupported) }
    pub fn pause(&self, _: EmptyRequest) -> Result<()> { Err(Error::Unsupported) }
    pub fn seek(&self, _: SeekRequest) -> Result<()> { Err(Error::Unsupported) }
    pub fn set_rate(&self, _: SetRateRequest) -> Result<()> { Err(Error::Unsupported) }
    pub fn set_volume(&self, _: SetVolumeRequest) -> Result<()> { Err(Error::Unsupported) }
    pub fn set_orientation(&self, _: OrientationRequest) -> Result<()> { Err(Error::Unsupported) }
    pub fn destroy(&self, _: EmptyRequest) -> Result<()> { Err(Error::Unsupported) }
    pub fn get_state(&self, _: EmptyRequest) -> Result<PlaybackState> { Err(Error::Unsupported) }
    pub fn get_property(&self, _: GetPropertyRequest) -> Result<PropertyResult> { Err(Error::Unsupported) }
    pub fn set_property(&self, _: SetPropertyRequest) -> Result<()> { Err(Error::Unsupported) }
    pub fn tracks(&self, _: EmptyRequest) -> Result<TracksResult> { Err(Error::Unsupported) }
    pub fn add_subtitle(&self, _: SubtitleRequest) -> Result<()> { Err(Error::Unsupported) }
    pub fn screenshot(&self, _: EmptyRequest) -> Result<ScreenshotResult> { Err(Error::Unsupported) }
}
