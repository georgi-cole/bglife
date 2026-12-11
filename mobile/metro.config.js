const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, "../src"), path.resolve(__dirname, "../public")];
// Shared assets resolve the registry through this app's React Native installation.
config.resolver.nodeModulesPaths = [...(config.resolver.nodeModulesPaths ?? []), path.resolve(__dirname, "node_modules")];
// Published catalogues are downloaded data and must never enter an IPA/APK bundle.
const escapedRoot = path.resolve(__dirname, "..").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const previousBlockList = config.resolver.blockList;
config.resolver.blockList = [
  ...(Array.isArray(previousBlockList) ? previousBlockList : previousBlockList ? [previousBlockList] : []),
  new RegExp(escapedRoot + "[/\\\\](?:content|content-dist)[/\\\\].*"),
];
module.exports = config;
