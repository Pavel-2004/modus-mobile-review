#!/bin/bash

echo "🚀 Starting Motus with Deepgram Server"
echo "======================================"

# Check if we're using Node 22
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed"
    exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 22 ]; then
    echo "⚠️  Warning: You're using Node.js $(node -v)"
    echo "   This project requires Node.js 22 or higher."
    echo "   Run 'nvm use 22' if you have nvm installed."
    echo ""
fi

# Check if server directory exists
if [ ! -d "server" ]; then
    echo "❌ Server directory not found!"
    echo "   Make sure you're running this from the project root."
    exit 1
fi

# Check if .env exists in server directory
if [ ! -f "server/.env" ]; then
    echo "📝 Setting up server environment..."
    cd server
    npm run setup
    cd ..
fi

# Check if Deepgram API key is set
if grep -q "your_deepgram_api_key_here" server/.env 2>/dev/null; then
    echo "⚠️  WARNING: Deepgram API key not configured!"
    echo "   Please run 'cd server && npm run setup' to configure your API key."
    echo "   Get your free API key from: https://console.deepgram.com/"
    echo ""
fi

echo "🚀 Starting the Deepgram server..."
echo "   Server will be available at: https://modus-backend.onrender.com"
echo "   WebSocket endpoint: wss://modus-backend.onrender.com/ws"
echo "   Health check: https://modus-backend.onrender.com/health"
echo ""
echo "📱 Your React Native app should connect to: wss://modus-backend.onrender.com/ws"
echo ""
echo "Press Ctrl+C to stop the server"
echo ""

# Start the server
cd server
npm run dev
