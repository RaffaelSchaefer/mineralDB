use mineraliensammlung::{catalog, import};
use std::path::PathBuf;
fn main() -> anyhow::Result<()> {
    let mut args = std::env::args_os().skip(1);
    let source = PathBuf::from(args.next().expect("Quelldatei fehlt"));
    let target = PathBuf::from(args.next().expect("Zielordner fehlt"));
    std::fs::create_dir_all(&target)?;
    let mut db = catalog::open(&target.join("Mineralien.sqlite"))?;
    println!("{} Stufen importiert.", import::import(&mut db, &source)?);
    Ok(())
}
