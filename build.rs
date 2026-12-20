fn main() {
    #[cfg(windows)]
    {
        println!("cargo:rerun-if-changed=BridgeOS.ico");
        winresource::WindowsResource::new()
            .set("ProductName", "BridgeOS")
            .set("FileDescription", "BridgeOS")
            .set("InternalName", "BridgeOS")
            .set("OriginalFilename", "BridgeOS.exe")
            .set_icon("BridgeOS.ico")
            .compile()
            .expect("Windows-Ressourcen für BridgeOS konnten nicht eingebunden werden");
    }
}
