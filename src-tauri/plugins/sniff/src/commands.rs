use tauri::{command, AppHandle, Runtime};

use crate::{models::*, SniffExt};

#[command]
pub(crate) fn sniff<R: Runtime>(app: AppHandle<R>, args: SniffArgs) -> crate::Result<SniffResult> {
    app.sniff().sniff(args)
}

#[command]
pub(crate) fn drive_login<R: Runtime>(
    app: AppHandle<R>,
    args: DriveLoginArgs,
) -> crate::Result<DriveLoginResult> {
    app.sniff().drive_login(args)
}
