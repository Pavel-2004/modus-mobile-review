#!/bin/bash

# Set up Node.js path for NVM installations
export PATH="/Users/pavelhalko/.nvm/versions/node/v22.11.0/bin:$PATH"

# Verify Node.js is available
echo "Node.js version: $(node --version)"
echo "Node.js path: $(which node)"

# Run the Android build
npx expo run:android
