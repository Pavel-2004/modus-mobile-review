#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

console.log('🔍 Testing Speech Recognition Setup...\n');

// Check if speech recognition packages are installed
const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const hasSpeechRecognition = packageJson.dependencies && packageJson.dependencies['expo-speech-recognition'];

console.log('📦 Package Dependencies:');
console.log(`   expo-speech-recognition: ${hasSpeechRecognition ? '✅ Installed' : '❌ Missing'}`);
console.log(`   Note: @react-native-voice/voice removed for Expo Go compatibility`);

// Check app.json configuration
const appJson = JSON.parse(fs.readFileSync('app.json', 'utf8'));
const plugins = appJson.expo.plugins || [];
const hasSpeechRecognitionPlugin = plugins.includes('expo-speech-recognition');

console.log('\n⚙️  App Configuration:');
console.log(`   expo-speech-recognition plugin: ${hasSpeechRecognitionPlugin ? '✅ Configured' : '❌ Missing'}`);
console.log(`   Note: @react-native-voice/voice plugin removed for Expo Go compatibility`);

// Check permissions
const iosInfoPlist = appJson.expo.ios?.infoPlist;
const hasMicrophonePermission = iosInfoPlist && iosInfoPlist.NSMicrophoneUsageDescription;
const hasSpeechPermission = iosInfoPlist && iosInfoPlist.NSSpeechRecognitionUsageDescription;

console.log('\n🔐 iOS Permissions:');
console.log(`   Microphone permission: ${hasMicrophonePermission ? '✅ Configured' : '❌ Missing'}`);
console.log(`   Speech recognition permission: ${hasSpeechPermission ? '✅ Configured' : '❌ Missing'}`);

const androidPermissions = appJson.expo.android?.permissions || [];
const hasRecordAudioPermission = androidPermissions.includes('android.permission.RECORD_AUDIO');
const hasInternetPermission = androidPermissions.includes('android.permission.INTERNET');

console.log('\n🔐 Android Permissions:');
console.log(`   RECORD_AUDIO permission: ${hasRecordAudioPermission ? '✅ Configured' : '❌ Missing'}`);
console.log(`   INTERNET permission: ${hasInternetPermission ? '✅ Configured' : '❌ Missing'}`);

console.log('\n🎯 Summary:');
const allGood = hasSpeechRecognition && hasSpeechRecognitionPlugin && 
                hasMicrophonePermission && hasSpeechPermission && hasRecordAudioPermission && hasInternetPermission;

if (allGood) {
  console.log('✅ App is configured for Expo Go compatibility!');
  console.log('   Demo transcription will work in Expo Go.');
  console.log('   For real speech recognition, create a development build.');
} else {
  console.log('❌ Some configuration is missing. Please check the items above.');
}

console.log('\n📱 To test the app:');
console.log('   1. Run: npx expo start');
console.log('   2. Open in Expo Go app');
console.log('   3. Tap the microphone button to start recording');
console.log('   4. Watch the demo transcription appear!');
console.log('\n📱 For real speech recognition:');
console.log('   1. Create a development build: npx expo run:ios/android');
console.log('   2. Install the development build on your device');
console.log('   3. Test real speech-to-text transcription'); 