use std::fs::{create_dir_all, OpenOptions};
use std::io::Write;
use tauri::Manager;
use tauri_plugin_sql::{Migration, MigrationKind};

/// Everything the app writes for itself (the log, the database) lives in the
/// user's app data, so a Windows update or a reinstall does not touch it.
fn app_dir(app: &tauri::AppHandle) -> std::path::PathBuf {
    let dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::path::PathBuf::from("."));
    let _ = create_dir_all(&dir);
    dir
}

fn log_line(app: &tauri::AppHandle, message: &str) {
    let path = app_dir(app).join("desktop.log");
    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) {
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let _ = writeln!(file, "{stamp} {message}");
    }
}

/// Called from the page: the web view reports what it did (SQLite opened, a
/// queue drained, the network came back) so the same facts can be checked from
/// outside the window.
#[tauri::command]
fn app_log(app: tauri::AppHandle, message: String) {
    log_line(&app, &message);
}

fn migrations() -> Vec<Migration> {
    vec![Migration {
        version: 1,
        description: "kv: the outbox queue and the local member mirror",
        sql: "create table if not exists kv (k text primary key, v text not null, updated_at text not null);",
        kind: MigrationKind::Up,
    }]
}

pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:tatweer.db", migrations())
                .build(),
        )
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![app_log])
        .setup(|app| {
            let handle = app.handle().clone();
            log_line(
                &handle,
                &format!(
                    "start version={} dir={:?}",
                    app.package_info().version,
                    app_dir(&handle)
                ),
            );
            /* --selftest: open the console with the flag the shim looks for, so
             * a Windows runner can drive the storage proof by itself. */
            if std::env::args().any(|a| a == "--selftest-verify") {
                let _ = tauri::WebviewWindowBuilder::new(
                    app,
                    "selftest",
                    tauri::WebviewUrl::App("selftest.html?selftest=verify".into()),
                )
                .title("Tatweer SAS self test")
                .inner_size(900.0, 600.0)
                .build();
            }
            if std::env::args().any(|a| a == "--selftest") {
                /* A page of its own, with the queue and the storage layer but no
                 * console app that can navigate away mid-test. */
                let _ = tauri::WebviewWindowBuilder::new(
                    app,
                    "selftest",
                    tauri::WebviewUrl::App("selftest.html?selftest=1".into()),
                )
                .title("Tatweer SAS self test")
                .inner_size(900.0, 600.0)
                .build();
            }
            check_updates(handle);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("failed to start the Tatweer desktop app");
}

/// Auto-update: on every launch, ask the release feed. A new version installs
/// and the app restarts on its own; no internet is not an error.
fn check_updates(app: tauri::AppHandle) {
    tauri::async_runtime::spawn(async move {
        use tauri_plugin_updater::UpdaterExt;
        let updater = match app.updater() {
            Ok(updater) => updater,
            Err(e) => {
                log_line(&app, &format!("updater unavailable: {e}"));
                return;
            }
        };
        match updater.check().await {
            Ok(Some(update)) => {
                log_line(&app, &format!("update available version={}", update.version));
                log_line(&app, &format!("installing update version={}", update.version));
                match update.download_and_install(|_, _| {}, || {}).await {
                    Ok(_) => {
                        log_line(&app, "update installed, restarting");
                        app.restart();
                    }
                    Err(e) => log_line(&app, &format!("update install failed: {e}")),
                }
            }
            Ok(None) => log_line(&app, "update check: up to date"),
            Err(e) => log_line(&app, &format!("update check failed: {e}")),
        }
    });
}
