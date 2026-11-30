#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'

const vitestBin = resolve('node_modules/vitest/vitest.mjs')

// The tests run without Node's own localStorage, so jsdom's is the one they
// see. Set here, not as `NODE_OPTIONS=... vitest` in package.json: that form
// is a POSIX shell's, and npm on Windows runs scripts in cmd.exe (#782).
const nodeOptions = [process.env.NODE_OPTIONS, '--no-experimental-webstorage'].filter(Boolean).join(' ')

const child = spawn(process.execPath, [vitestBin, ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, NODE_OPTIONS: nodeOptions },
})

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal)
    return
  }

  process.exit(code ?? 1)
})
