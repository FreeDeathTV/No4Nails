#!/usr/bin/env node
/**
 * Build script for packaging Electron app
 * Handles TypeScript compilation and electron-builder packaging
 */

const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const { promisify } = require('util');

const execPromise = promisify(exec);

async function build() {
  try {
    console.log('🔨 Building The Nail Room Desktop App...\n');

    // Step 1: Compile Electron TypeScript files
    console.log('📦 Compiling Electron main process...');
    await execPromise('npx tsc src/electron/main.ts src/electron/preload.ts --outDir dist/electron --lib es2020 --module commonjs --target es2020 --skipLibCheck --esModuleInterop');

    // Rename compiled JS to .cjs so they are treated as CommonJS even when
    // the root package.json sets \"type\": \"module\".
    const electronDir = path.join(__dirname, '..', 'dist', 'electron');
    const entries = ['main', 'preload'];
    for (const name of entries) {
      const jsPath = path.join(electronDir, `${name}.js`);
      const cjsPath = path.join(electronDir, `${name}.cjs`);
      if (fs.existsSync(jsPath)) {
        fs.renameSync(jsPath, cjsPath);
      }
    }

    console.log('✅ Electron files compiled as .cjs\n');

    // Step 2: Ensure production env file is in place
    const envSource = path.join(__dirname, '..', '.env.production.userno4');
    const envTarget = path.join(__dirname, '..', '.env.production');
    if (fs.existsSync(envSource)) {
      console.log('🌱 Loading production env from .env.production.userno4');
      fs.copyFileSync(envSource, envTarget);
    } else {
      console.warn('⚠️ .env.production.userno4 not found; using existing env configuration');
    }

    // Step 3: Build Next.js
    console.log('🔨 Building Next.js app...');
    await execPromise('next build');
    console.log('✅ Next.js build complete\n');

    // Step 4: Copy electron compiled files to dist
    console.log('📋 Copying Electron files...');
    if (!fs.existsSync('dist')) {
      fs.mkdirSync('dist', { recursive: true });
    }
    // Files are already compiled to dist/electron

    // Step 5: Run electron-builder
    console.log('📦 Packaging with electron-builder...');
    await execPromise('electron-builder');
    console.log('✅ Package created\n');

    console.log('🎉 Build complete! Check the /dist folder for the installer.');
  } catch (error) {
    console.error('❌ Build failed:', error.message);
    process.exit(1);
  }
}

build();
