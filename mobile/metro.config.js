const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

config.resolver.assetExts = [...config.resolver.assetExts, "tflite"];

// Keep JSON in sourceExts so model metadata and i18n dictionaries import as data.

module.exports = config;
