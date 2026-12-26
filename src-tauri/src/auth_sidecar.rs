use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

pub struct AuthSidecar {
    pub base_url: String,
    child: Option<Child>,
}

pub fn resolve_auth_script(exe_dir: &Path) -> PathBuf {
    let candidate = exe_dir.join("auth-server").join("server.js");
    if candidate.exists() {
        return candidate;
    }
    PathBuf::from("drimf-auth-site/server.js")
}

impl AuthSidecar {
    pub fn start(profile_dir: &Path, script_path: &Path) -> Self {
        let port = 38471u16;
        let base_url = format!("http://127.0.0.1:{port}");
        if !script_path.exists() {
            return Self {
                base_url,
                child: None,
            };
        }

        let mut cmd = Command::new("node");
        cmd.arg(script_path)
            .env("PORT", port.to_string())
            .env("DRIMF_PROFILE_DIR", profile_dir)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());

        #[cfg(target_os = "windows")]
        {
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }

        let child = cmd.spawn().ok();
        Self { base_url, child }
    }

    pub fn stop(&mut self) {
        if let Some(mut child) = self.child.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

impl Drop for AuthSidecar {
    fn drop(&mut self) {
        self.stop();
    }
}
