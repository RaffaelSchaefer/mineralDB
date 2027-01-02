use std::{env, path::PathBuf, process::Command};

fn main() {
    println!("cargo:rerun-if-changed=../scripts/build-labels.mjs");
    println!("cargo:rerun-if-changed=../src");
    println!("cargo:rerun-if-changed=../package-lock.json");
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    assert!(Command::new("node")
        .current_dir("..")
        .arg("scripts/build-labels.mjs")
        .arg(out.join("labels.js"))
        .arg(out.join("gallery.js"))
        .status()
        .expect("Node is required to build the MCP renderers")
        .success());
    tauri_build::build()
}
