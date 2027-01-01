// SPDX-License-Identifier: MIT
use std::io::{self, Read};
use std::path::PathBuf;
use std::process::ExitCode;
use std::sync::Arc;
use std::time::Duration;

use factory_panel::{
    ingress,
    owners::HeldOwners,
    wire::{Code, FRAME_LIMIT, Request},
};

fn launch() -> Result<(), Code> {
    let mut args = std::env::args_os().skip(1);
    let mode = args.next().ok_or(Code::InvalidRequest)?;
    if mode == "--version" && args.next().is_none() {
        println!(
            "factory-panel {} (M65 IPC {})",
            env!("CARGO_PKG_VERSION"),
            factory_panel::wire::PROTOCOL
        );
        return Ok(());
    }
    let root = match args.next() {
        None => ingress::default_state()?,
        Some(flag) if flag == "--state" => {
            args.next().map(PathBuf::from).ok_or(Code::InvalidRequest)?
        }
        Some(_) => return Err(Code::InvalidRequest),
    };
    if args.next().is_some() {
        return Err(Code::InvalidRequest);
    }
    match mode.to_str() {
        Some("serve") => {
            let mut server = ingress::Server::bind(&root, Arc::new(HeldOwners))?;
            loop {
                match server.step() {
                    Ok(true) => (),
                    Ok(false) => std::thread::sleep(Duration::from_millis(50)),
                    Err(code) => return Err(code),
                }
            }
        }
        Some("request") => {
            let mut input = Vec::new();
            io::stdin()
                .take((FRAME_LIMIT + 1) as u64)
                .read_to_end(&mut input)
                .map_err(|_| Code::Transport)?;
            if input.len() > FRAME_LIMIT {
                return Err(Code::Limit);
            }
            let request: Request =
                serde_json::from_slice(&input).map_err(|_| Code::InvalidRequest)?;
            let result = ingress::request(&root, &request)?;
            serde_json::to_writer(io::stdout().lock(), &result).map_err(|_| Code::Transport)?;
            Ok(())
        }
        _ => Err(Code::InvalidRequest),
    }
}

fn main() -> ExitCode {
    match launch() {
        Ok(()) => ExitCode::SUCCESS,
        Err(code) => {
            eprintln!("factory-panel: {code}");
            ExitCode::FAILURE
        }
    }
}
