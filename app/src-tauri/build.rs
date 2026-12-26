use std::{env, path::PathBuf, process::Command};

fn main() {
    println!("cargo:rerun-if-changed=../scripts/build-labels.mjs");
    println!("cargo:rerun-if-changed=../src");
    println!("cargo:rerun-if-changed=../package-lock.json");
    let bundle = PathBuf::from(env::var_os("OUT_DIR").unwrap()).join("labels.js");
    assert!(Command::new("node")
        .current_dir("..")
        .arg("scripts/build-labels.mjs")
        .arg(bundle)
        .status()
        .expect("Node is required to build the label renderer")
        .success());
    tauri_build::build()
}
