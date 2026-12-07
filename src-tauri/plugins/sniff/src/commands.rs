use tauri::{command, AppHandle, Runtime};

use crate::{models::*, SniffExt};

#[command]
pub(crate) fn sniff<R: Runtime>(app: AppHandle<R>, args: SniffArgs) -> crate::Result<SniffResult> {
    app.sniff().sniff(args)
}
