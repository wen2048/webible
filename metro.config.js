const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Bundle offline SQLite databases and custom fonts
config.resolver.assetExts = [...config.resolver.assetExts, 'db'];

module.exports = config;
