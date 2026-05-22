#!/usr/bin/env node

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

console.log('🚀 Starting Motus Server...\n');

// Check if we're using the correct Node version
const nodeVersion = process.version;
const majorVersion = parseInt(nodeVersion.slice(1).split('.')[0]);

if (majorVersion < 22) {
  console.warn(`⚠️  Warning: You're using Node.js ${nodeVersion}`);
  console.warn('   This project requires Node.js 22 or higher.');
  console.warn('   Run "nvm use 22" if you have nvm installed.\n');
}

const serverDir = path.join(__dirname, '..', 'server');

// Check if server directory exists
if (!fs.existsSync(serverDir)) {
  console.error('❌ Server directory not found!');
  console.error('   Make sure you\'re running this from the project root.');
  process.exit(1);
}

// Check if node_modules exists in server directory
const serverNodeModules = path.join(serverDir, 'node_modules');
if (!fs.existsSync(serverNodeModules)) {
  console.log('📦 Installing server dependencies...');
  
  const npmInstall = spawn('npm', ['install'], {
    cwd: serverDir,
    stdio: 'inherit',
    shell: true
  });
  
  npmInstall.on('close', (code) => {
    if (code !== 0) {
      console.error('❌ Failed to install dependencies');
      process.exit(1);
    }
    startServer();
  });
} else {
  startServer();
}

function startServer() {
  console.log('🚀 Starting server in development mode...\n');
  
  const serverProcess = spawn('npm', ['run', 'dev'], {
    cwd: serverDir,
    stdio: 'inherit',
    shell: true
  });
  
  serverProcess.on('close', (code) => {
    console.log(`\n📴 Server stopped with code ${code}`);
  });
  
  // Handle graceful shutdown
  process.on('SIGINT', () => {
    console.log('\n🛑 Shutting down server...');
    serverProcess.kill('SIGINT');
  });
}