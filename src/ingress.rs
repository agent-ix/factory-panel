// SPDX-License-Identifier: MIT
//! Private Unix socket transport, distinct from the independent enrollment authority.

use std::fs::{self, DirBuilder, OpenOptions};
use std::io::{self, Read, Write};
use std::os::unix::fs::{DirBuilderExt, FileTypeExt, MetadataExt, OpenOptionsExt, PermissionsExt};
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use nix::fcntl::{Flock, FlockArg, OFlag};
use nix::unistd::geteuid;
use serde::{Serialize, de::DeserializeOwned};
use uuid::Uuid;

use crate::application::Application;
use crate::owners::{Invocation, Owners, PanelOwners, Peer};
use crate::wire::{Answer, Code, FRAME_LIMIT, PROTOCOL, Request, Response};

const IPC_TIMEOUT: Duration = Duration::from_secs(2);
const SOCKET: &str = "control.sock";

/// Default user-local custody path. No project-relative lookup is performed.
pub fn default_state() -> Result<PathBuf, Code> {
    let home = std::env::var_os("HOME")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .ok_or(Code::Transport)?;
    Ok(home.join(".ix").join("fp"))
}

/// Non-root, privately bound service. Owner ports are injected before the transport accepts clients.
pub struct Server {
    app: Application,
    listener: UnixListener,
    path: PathBuf,
    uid: u32,
    _lock: Flock<fs::File>,
}

impl Server {
    /// Bind the explicit service once in a user-owned private directory.
    pub fn bind(root: &Path, owners: Arc<dyn Owners>) -> Result<Self, Code> {
        Self::bind_with(root, |_, _| Ok(owners))
    }

    /// Bind the installed service with its versioned, kernel-user-bound local client registry.
    pub fn bind_panel(root: &Path) -> Result<Self, Code> {
        Self::bind_with(root, |db, uid| {
            let owners: Arc<dyn Owners> = Arc::new(PanelOwners::open(db, uid)?);
            Ok(owners)
        })
    }

    fn bind_with(
        root: &Path,
        owners: impl FnOnce(&Path, u32) -> Result<Arc<dyn Owners>, Code>,
    ) -> Result<Self, Code> {
        let uid = geteuid().as_raw();
        if uid == 0 || !root.is_absolute() {
            return Err(Code::Transport);
        }
        let mut builder = DirBuilder::new();
        builder.recursive(true).mode(0o700);
        match builder.create(root) {
            Ok(()) => {}
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {}
            Err(_) => return Err(Code::Transport),
        }
        let metadata = fs::symlink_metadata(root).map_err(|_| Code::Transport)?;
        if !metadata.is_dir()
            || metadata.uid() != uid
            || metadata.mode() & 0o077 != 0
            || fs::canonicalize(root).ok().as_deref() != Some(root)
        {
            return Err(Code::Transport);
        }
        let lock_file = OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .mode(0o600)
            .custom_flags(OFlag::O_NOFOLLOW.bits())
            .open(root.join("service.lock"))
            .map_err(|_| Code::Transport)?;
        let lock_meta = lock_file.metadata().map_err(|_| Code::Transport)?;
        if !lock_meta.is_file() || lock_meta.uid() != uid || lock_meta.mode() & 0o077 != 0 {
            return Err(Code::Transport);
        }
        let lock =
            Flock::lock(lock_file, FlockArg::LockExclusiveNonblock).map_err(|_| Code::Transport)?;
        let db = root.join("views.sqlite3");
        for name in [
            "views.sqlite3",
            "views.sqlite3-wal",
            "views.sqlite3-shm",
            "views.sqlite3-journal",
        ] {
            match fs::symlink_metadata(root.join(name)) {
                Ok(m) if !m.is_file() || m.uid() != uid || m.mode() & 0o077 != 0 => {
                    return Err(Code::Transport);
                }
                Err(error) if error.kind() != io::ErrorKind::NotFound => {
                    return Err(Code::Transport);
                }
                _ => {}
            }
        }
        OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .mode(0o600)
            .custom_flags(OFlag::O_NOFOLLOW.bits())
            .open(&db)
            .map_err(|_| Code::Transport)?;
        let owners = owners(&db, uid)?;
        let app = Application::open(&db, owners)?;
        let path = root.join(SOCKET);
        match fs::symlink_metadata(&path) {
            Ok(m) if m.file_type().is_socket() && m.uid() == uid => {
                if UnixStream::connect(&path).is_ok() {
                    return Err(Code::Transport);
                }
                fs::remove_file(&path).map_err(|_| Code::Transport)?;
            }
            Ok(_) => return Err(Code::Transport),
            Err(error) if error.kind() == io::ErrorKind::NotFound => {}
            Err(_) => return Err(Code::Transport),
        }
        let listener = UnixListener::bind(&path).map_err(|_| Code::Transport)?;
        fs::set_permissions(&path, fs::Permissions::from_mode(0o600))
            .map_err(|_| Code::Transport)?;
        listener
            .set_nonblocking(true)
            .map_err(|_| Code::Transport)?;
        Ok(Self {
            app,
            listener,
            path,
            uid,
            _lock: lock,
        })
    }

    /// Accept one bounded invocation or progress pending work on an idle step.
    pub fn step(&mut self) -> Result<bool, Code> {
        match self.listener.accept() {
            Ok((stream, _)) => {
                let _ = self.handle(stream);
                self.app.tick()?;
                Ok(true)
            }
            Err(error)
                if error.kind() == io::ErrorKind::WouldBlock
                    || error.kind() == io::ErrorKind::Interrupted =>
            {
                self.app.tick()?;
                Ok(false)
            }
            Err(_) => Err(Code::Transport),
        }
    }

    fn handle(&mut self, mut stream: UnixStream) -> Result<(), Code> {
        stream.set_nonblocking(false).map_err(|_| Code::Transport)?;
        timeouts(&stream)?;
        let peer = peer(&stream)?;
        if peer.uid != self.uid {
            return Err(Code::Transport);
        }
        let response = match read_frame(&mut stream) {
            Ok(request) => self.app.request(
                Invocation {
                    peer,
                    challenge: Uuid::new_v4(),
                },
                request,
            ),
            Err(code) => Response {
                version: PROTOCOL,
                request_id: Uuid::nil(),
                answer: Answer::Error { code },
            },
        };
        write_frame(&mut stream, &response)
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.path);
    }
}

#[cfg(any(target_os = "linux", target_os = "android"))]
fn peer(stream: &UnixStream) -> Result<Peer, Code> {
    let credential =
        nix::sys::socket::getsockopt(stream, nix::sys::socket::sockopt::PeerCredentials)
            .map_err(|_| Code::Transport)?;
    Ok(Peer {
        uid: credential.uid(),
        process: u32::try_from(credential.pid()).ok(),
    })
}

#[cfg(not(any(target_os = "linux", target_os = "android")))]
fn peer(stream: &UnixStream) -> Result<Peer, Code> {
    let (uid, _) = nix::unistd::getpeereid(stream).map_err(|_| Code::Transport)?;
    Ok(Peer {
        uid: uid.as_raw(),
        process: None,
    })
}

fn timeouts(stream: &UnixStream) -> Result<(), Code> {
    stream
        .set_read_timeout(Some(IPC_TIMEOUT))
        .map_err(|_| Code::Transport)?;
    stream
        .set_write_timeout(Some(IPC_TIMEOUT))
        .map_err(|_| Code::Transport)
}

/// Exchange one bounded frame with the explicitly installed local service.
pub fn request(root: &Path, request: &Request) -> Result<Response, Code> {
    let path = root.join(SOCKET);
    let uid = geteuid().as_raw();
    let dir = fs::symlink_metadata(root).map_err(|_| Code::Transport)?;
    let endpoint = fs::symlink_metadata(&path).map_err(|_| Code::Transport)?;
    if !dir.is_dir()
        || dir.uid() != uid
        || dir.mode() & 0o077 != 0
        || fs::canonicalize(root).ok().as_deref() != Some(root)
        || !endpoint.file_type().is_socket()
        || endpoint.uid() != uid
        || endpoint.mode() & 0o077 != 0
    {
        return Err(Code::Transport);
    }
    let mut stream = UnixStream::connect(&path).map_err(|_| Code::Transport)?;
    if peer(&stream)?.uid != uid {
        return Err(Code::Transport);
    }
    timeouts(&stream)?;
    write_frame(&mut stream, request)?;
    let response: Response = read_frame(&mut stream)?;
    if response.version != PROTOCOL || response.request_id != request.request_id {
        return Err(Code::Protocol);
    }
    Ok(response)
}

fn read_frame<T: DeserializeOwned>(stream: &mut UnixStream) -> Result<T, Code> {
    let mut length = [0; 4];
    stream
        .read_exact(&mut length)
        .map_err(|_| Code::Transport)?;
    let length = usize::try_from(u32::from_be_bytes(length)).map_err(|_| Code::Limit)?;
    if length > FRAME_LIMIT {
        return Err(Code::Limit);
    }
    let mut body = vec![0; length];
    stream.read_exact(&mut body).map_err(|_| Code::Transport)?;
    serde_json::from_slice(&body).map_err(|_| Code::InvalidRequest)
}

fn write_frame<T: Serialize>(stream: &mut UnixStream, message: &T) -> Result<(), Code> {
    let body = serde_json::to_vec(message).map_err(|_| Code::InvalidRequest)?;
    if body.len() > FRAME_LIMIT {
        return Err(Code::Limit);
    }
    let length = u32::try_from(body.len()).map_err(|_| Code::Limit)?;
    stream
        .write_all(&length.to_be_bytes())
        .map_err(|_| Code::Transport)?;
    stream.write_all(&body).map_err(|_| Code::Transport)
}
