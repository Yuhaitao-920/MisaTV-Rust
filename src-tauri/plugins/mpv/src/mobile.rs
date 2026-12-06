use serde::de::DeserializeOwned;
use tauri::{
    plugin::{PluginApi, PluginHandle},
    AppHandle, Runtime,
};

use crate::{
    EmptyRequest, LoadFileRequest, Result, SeekRequest, SetRateRequest, SetVolumeRequest,
};

pub fn init<R: Runtime, C: DeserializeOwned>(
    _app: &AppHandle<R>,
    api: PluginApi<R, C>,
) -> Result<Mpv<R>> {
    #[cfg(target_os = "android")]
    {
        let handle = api.register_android_plugin("com.misatv.plugin.mpv", "MpvPlugin")?;
        Ok(Mpv(handle))
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = api;
        Err(crate::Error::Unsupported)
    }
}

pub struct Mpv<R: Runtime>(PluginHandle<R>);

impl<R: Runtime> Mpv<R> {
    pub fn create(&self, payload: EmptyRequest) -> Result<()> {
        self.0.run_mobile_plugin("create", payload).map_err(Into::into)
    }

    pub fn load_file(&self, payload: LoadFileRequest) -> Result<()> {
        self.0.run_mobile_plugin("loadFile", payload).map_err(Into::into)
    }

    pub fn play(&self, payload: EmptyRequest) -> Result<()> {
        self.0.run_mobile_plugin("play", payload).map_err(Into::into)
    }

    pub fn pause(&self, payload: EmptyRequest) -> Result<()> {
        self.0.run_mobile_plugin("pause", payload).map_err(Into::into)
    }

    pub fn seek(&self, payload: SeekRequest) -> Result<()> {
        self.0.run_mobile_plugin("seek", payload).map_err(Into::into)
    }

    pub fn set_rate(&self, payload: SetRateRequest) -> Result<()> {
        self.0.run_mobile_plugin("setRate", payload).map_err(Into::into)
    }

    pub fn set_volume(&self, payload: SetVolumeRequest) -> Result<()> {
        self.0.run_mobile_plugin("setVolume", payload).map_err(Into::into)
    }

    pub fn destroy(&self, payload: EmptyRequest) -> Result<()> {
        self.0.run_mobile_plugin("destroy", payload).map_err(Into::into)
    }
}
