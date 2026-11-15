import * as fs from "fs";
import * as path from "path";

const ASSETS_DIR = path.join(__dirname, "..", "..", "assets");

export function assetPath(...segments: string[]): string {
    return path.join(ASSETS_DIR, ...segments);
}

export function readJsonAsset<T = any>(...segments: string[]): T {
    return JSON.parse(fs.readFileSync(assetPath(...segments), "utf8"));
}
