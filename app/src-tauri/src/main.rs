// Kein Konsolenfenster in der fertigen App.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tear_lib::run()
}
