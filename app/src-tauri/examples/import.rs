use crystal_journey::{catalog, import, index};
use std::path::PathBuf;
fn main() -> anyhow::Result<()> {
    let mut args = std::env::args_os().skip(1);
    let source = PathBuf::from(args.next().expect("Quelldatei fehlt"));
    let target = PathBuf::from(args.next().expect("Zielordner fehlt"));
    std::fs::create_dir_all(&target)?;
    let mut db = catalog::open(&target.join("Mineralien.sqlite"))?;
    let table = import::read(&source)?;
    let link_photos = table.preview(None)?.photos > 0;
    println!("{:?}", table.import(&mut db, link_photos, None)?);
    // Optional: Fotoordner, dessen Bilder danach über den Dateinamen zugeordnet werden.
    if let Some(folder) = args.next() {
        println!("{:?}", index::index(&mut db, folder.as_ref())?.0);
    }
    Ok(())
}
