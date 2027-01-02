import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import {
  chmod,
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import {
  STEP_DEFINITIONS,
  ReleaseVerificationError,
  buildCommandEnvironment,
  invalidateWebGateOutput,
  parseCli,
  publishWebGateReceipt,
  validatePackageManifest,
  validateWebGateReceipt,
  verifyWebRelease,
} from '../../scripts/verify-release.mjs'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const externalOutput = '/tmp/stoa-web-gate-run.json'
const sha = (character) => character.repeat(64)
const clone = (value) => JSON.parse(JSON.stringify(value))
// The verifier is POSIX-only: it runs in the backend release gate and the Linux
// CI job, and refuses any output parent it cannot check with getuid and 0700.
// These tests pin POSIX paths, owners and modes, so a Windows checkout skips
// them instead of leaving `npm run test:release` red there.
const posixOnly = { skip: process.platform === 'win32' && 'the verifier is POSIX-only' }

function checkout(overrides = {}) {
  return {
    nodeModules: 'absent',
    dist: 'absent',
    alternateLocks: [],
    nativeRoots: [],
    packageJson: { bytes: 100, sha256: sha('1') },
    packageLock: { bytes: 200, sha256: sha('2') },
    projectNpmrc: 'absent',
    runtimeShims: [],
    sourceTreeSha256: sha('3'),
    ...overrides,
  }
}

function executionCheckouts() {
  return [
    checkout(),
    checkout(),
    checkout(),
    checkout({ nodeModules: 'directory' }),
    checkout({ nodeModules: 'directory' }),
    checkout({ nodeModules: 'directory' }),
    checkout({ nodeModules: 'directory' }),
    checkout({ nodeModules: 'directory' }),
    checkout({ nodeModules: 'directory' }),
    checkout({ nodeModules: 'directory', dist: 'directory' }),
    checkout({ nodeModules: 'directory', dist: 'directory' }),
    checkout({ nodeModules: 'directory', dist: 'directory' }),
    checkout({ nodeModules: 'directory', dist: 'directory' }),
  ]
}

function artifact(overrides = {}) {
  return {
    path: 'dist',
    files: 3,
    bytes: 300,
    treeSha256: sha('4'),
    sourceMaps: [],
    forbiddenMatches: [],
    ...overrides,
  }
}

function harness(overrides = {}) {
  const calls = []
  const published = []
  let invalidations = 0
  const initial = overrides.checkout ?? checkout()
  const commandResults = overrides.commandResults ?? new Map()
  const checkoutStates = [...(
    overrides.checkoutStates
    ?? (overrides.checkout ? [initial] : executionCheckouts())
  )]
  const artifactStates = [...(overrides.artifactStates ?? [overrides.artifact ?? artifact()])]
  const nextState = (states) => states.length > 1 ? states.shift() : states[0]

  const operations = {
    runtimeIdentity: async () => ({
      node: '20.20.2',
      npm: '10.8.2',
      platform: 'darwin',
      arch: 'arm64',
      ...(overrides.runtime ?? {}),
    }),
    inspectCheckout: async () => nextState(checkoutStates),
    runCommand: async (step) => {
      calls.push(clone(step))
      return commandResults.get(step.id) ?? {
        exitCode: 0,
        stdout: Buffer.from(`private stdout from ${step.id}`),
        stderr: Buffer.alloc(0),
      }
    },
    inspectArtifact: async () => nextState(artifactStates),
    invalidateOutput: async () => { invalidations += 1 },
    publishReceipt: async (_output, receipt) => { published.push(clone(receipt)) },
  }

  return {
    calls,
    operations,
    published,
    get invalidations() { return invalidations },
  }
}

// A workflow line that sets `if` or `continue-on-error`, at the given indent
// (any, by default). YAML also takes the key in quotes, or a space before the colon.
const setsKey = (keys, indent = '\\s*') => new RegExp(`^${indent}(- )?(?<quote>["']?)(${keys})\\k<quote>\\s*:`)
const SOFTENING = 'if|continue-on-error'

async function expectPolicyFailure(promise, code) {
  await assert.rejects(
    promise,
    (error) => error instanceof ReleaseVerificationError && error.code === code,
  )
}

// The production deploy gate runs this file twice: through `test:release`,
// and by itself (#101). The second does not depend on package.json, so
// dropping this file from `test:release` still meets PACKAGE_SCRIPT_DRIFT
// here; dropping the step instead is met by this test through `test:release`.
test('the production deploy gate runs this file by itself, ahead of the publish job', async () => {
  const workflow = await readFile(path.join(repoRoot, '.github/workflows/deploy-production.yml'), 'utf8')
  const lines = workflow.split(/\r?\n/)
  const jobAt = (name) => lines.findIndex((line) => line === `  ${name}:`)
  const verifyAt = jobAt('verify')
  assert.ok(verifyAt >= 0, 'the deploy workflow has a verify job')
  const nextJob = lines.findIndex((line, index) => index > verifyAt && /^ {2}[A-Za-z][\w-]*:\s*$/.test(line))
  const verifyJob = lines.slice(verifyAt, nextJob < 0 ? undefined : nextJob)
  const runAt = verifyJob.findIndex((line) => /^\s+run: node --test tests\/release\/verify-release\.test\.mjs\s*$/.test(line))
  assert.ok(runAt >= 0, 'the verify job runs `node --test tests/release/verify-release.test.mjs` as its own step')
  // The step and its job must be able to fail the gate: no condition that
  // skips them, no continue-on-error that lets a failure through.
  const isStepStart = (line) => /^ {6}- /.test(line)
  let stepStart = runAt
  while (stepStart > 0 && !isStepStart(verifyJob[stepStart])) stepStart -= 1
  const stepEnd = verifyJob.findIndex((line, index) => index > stepStart && isStepStart(line))
  const step = verifyJob.slice(stepStart, stepEnd < 0 ? undefined : stepEnd)
  const softening = setsKey(SOFTENING)
  assert.ok(!step.some((line) => softening.test(line)), 'the verifier step has no `if:` or `continue-on-error:`')
  assert.ok(
    !verifyJob.some((line) => setsKey(SOFTENING, ' {4}').test(line)),
    'the verify job has no `if:` or `continue-on-error:`',
  )
  const deploy = lines.slice(jobAt('deploy'))
  assert.ok(jobAt('deploy') > verifyAt, 'the publish job comes after the gate')
  assert.ok(deploy.some((line) => /^\s+needs: verify\s*$/.test(line)), 'the publish job waits for the gate')
})

// Neither gate collects tests/release by glob: a file runs only if
// `test:release` names it or a workflow step runs it by itself. The development
// startup bypass check sat here unrun by either gate until #321. A step only
// counts if it is in a job that gates (not the publish job) and nothing on
// the step or the job can skip it or let its failure through. The PR gate is
// split into parallel jobs: the ones that gate are those its summary job needs.
const GATES = [
  { workflow: 'deploy-production.yml', gatingJobs: () => ['verify'] },
  { workflow: 'redesign-gate.yml', gatingJobs: (workflow) => neededJobs(workflow, 'gate') },
]

const readWorkflow = (name) => readFile(path.join(repoRoot, '.github/workflows', name), 'utf8')
const isCode = (line) => line.trim() !== '' && !/^\s*#/.test(line)

// Every job's lines, by id. Line-based, so a job key written in a way this
// does not read fails here instead of going unseen.
function jobsOf(workflow) {
  const lines = workflow.split(/\r?\n/)
  const jobsAt = lines.indexOf('jobs:')
  assert.ok(jobsAt >= 0, 'the workflow has jobs')
  const jobs = new Map()
  let current
  for (const line of lines.slice(jobsAt + 1).filter(isCode)) {
    assert.match(line, /^ {2}/, 'jobs is the last top-level key')
    if (/^ {2}\S/.test(line)) {
      const key = /^ {2}([A-Za-z][\w-]*):\s*$/.exec(line)
      assert.ok(key, `a job key this test can read: ${line}`)
      current = []
      jobs.set(key[1], current)
    }
    assert.ok(current, 'the first line under jobs is a job key')
    current.push(line)
  }
  return jobs
}

function neededJobs(workflow, job) {
  const needs = (jobsOf(workflow).get(job) ?? []).flatMap((line) => /^ {4}needs: \[(.+)\]\s*$/.exec(line)?.[1] ?? [])
  assert.equal(needs.length, 1, `the ${job} job lists its needs as [a, b]`)
  return needs[0].split(',').map((name) => name.trim())
}

function gatingRuns(workflow, job) {
  const jobLines = jobsOf(workflow).get(job)
  assert.ok(jobLines, `the workflow has a ${job} job`)
  assert.ok(
    !jobLines.some((line) => setsKey(SOFTENING, ' {4}').test(line)),
    `the ${job} job has no \`if:\` or \`continue-on-error:\``,
  )
  const starts = jobLines.flatMap((line, index) => (/^ {6}- /.test(line) ? [index] : []))
  return starts
    .map((at, index) => jobLines.slice(at, starts[index + 1]))
    .filter((step) => !step.some((line) => setsKey(SOFTENING, '( {6}| {8})').test(line)))
    .flatMap((step) => step.flatMap((line, index) => {
      const run = /^\s+(?:- )?run: (.+?)\s*$/.exec(line)
      if (!run) return []
      // A block script: the lines below it, without their indent.
      if (run[1] === '|') {
        const below = step.slice(index + 1)
        const end = below.findIndex((next) => !next.startsWith(' '.repeat(10)))
        return [below.slice(0, end < 0 ? undefined : end).map((next) => next.slice(10)).join('\n')]
      }
      return [run[1]]
    }))
}

test('every release test runs in both gates', async () => {
  const packageJson = JSON.parse(await readFile(path.join(repoRoot, 'package.json'), 'utf8'))
  const listed = packageJson.scripts['test:release'].split(/\s+/)
  const gates = await Promise.all(GATES.map(async ({ workflow, gatingJobs }) => {
    const text = await readWorkflow(workflow)
    return { name: workflow, runs: gatingJobs(text).flatMap((job) => gatingRuns(text, job)) }
  }))
  const files = (await readdir(path.join(repoRoot, 'tests/release')))
    .filter((name) => name.endsWith('.test.mjs'))
    .map((name) => `tests/release/${name}`)
  assert.ok(files.length > 0, 'no release tests found, so this proves nothing')

  const unrun = files.flatMap((file) => gates
    .filter(({ runs }) => !runs.includes(`node --test ${file}`)
      && !(listed.includes(file) && runs.includes('npm run test:release')))
    .map(({ name }) => `${file} in ${name}`))
  assert.deepEqual(unrun, [])
})

// A high or critical advisory in a production dependency stops both gates
// (#419): the PR before it merges, the push to main before the publish job.
// The command exactly as written, so `|| true`, a lower bar (`critical`) or a
// broader scope (dev packages: build and test tools, which the shipped code
// does not import, as dependencyAdvisories419 checks) is a visible change here
// too. gatingRuns already leaves out a step that `if:` or `continue-on-error:`
// can skip or let through.
const PRODUCTION_AUDIT = 'npm audit --omit=dev --audit-level=high'

test('both gates fail on a high advisory in a production dependency', async () => {
  for (const { workflow, gatingJobs } of GATES) {
    const text = await readWorkflow(workflow)
    const runs = gatingJobs(text).flatMap((job) => gatingRuns(text, job))
    assert.ok(runs.length > 0, `no steps read from ${workflow}, so this proves nothing`)
    assert.ok(runs.includes(PRODUCTION_AUDIT), `${workflow} runs \`${PRODUCTION_AUDIT}\` as a step that can fail it`)
  }
})

// main's branch protection requires one check, by name: the PR gate's summary
// job. GitHub counts a skipped required check as passed, so that job has to run
// whatever became of the others, and fail unless every one of them succeeded.
test('the PR gate has one summary job, named as branch protection requires, that needs every other job', async () => {
  const workflow = await readWorkflow('redesign-gate.yml')
  const jobs = jobsOf(workflow)
  const named = [...jobs].filter(([, lines]) => lines.some((line) => /^ {4}name: Redesign gate$/.test(line)))
  assert.deepEqual(named.map(([job]) => job), ['gate'], 'only the summary job is named exactly `Redesign gate`')

  const others = [...jobs.keys()].filter((job) => job !== 'gate')
  assert.ok(others.length > 0, 'no other jobs found, so this proves nothing')
  assert.deepEqual(neededJobs(workflow, 'gate').sort(), others.sort(), 'gate needs every other job')
  // Asserts that no needed job has an `if:` or `continue-on-error:`.
  for (const job of others) assert.ok(gatingRuns(workflow, job).length > 0, `${job} runs something`)
  assert.ok(
    !workflow.split(/\r?\n/).some((line) => setsKey('continue-on-error').test(line)),
    'nothing in the PR gate lets a failure through',
  )
})

// Exactly as written, so `|| true` is seen; gatingRuns leaves out a step with
// an `if:` or `continue-on-error:`. The other commands are pinned by the audit,
// release test and shard tests around this one.
test('the PR gate runs each static check and the build as steps that can fail it', async () => {
  const workflow = await readWorkflow('redesign-gate.yml')
  const expected = {
    checks: [
      'npm run lint',
      'npm run typecheck',
      [
        'curl -fsSL -o /tmp/route-inventory.json \\',
        '  https://raw.githubusercontent.com/stoasystem/stoa-backend/main/docs/security/route-authorization-inventory.json',
        'npm run check:api-contract -- --inventory /tmp/route-inventory.json',
      ].join('\n'),
      [
        'curl -fsSL -o /tmp/constellation-zones.json \\',
        '  https://raw.githubusercontent.com/stoasystem/stoa-backend/main/src/stoa/services/constellation_zones.json',
        'node scripts/check-zones.mjs --zones /tmp/constellation-zones.json',
      ].join('\n'),
      'npm run check:untranslated',
      'npm run check:eszett',
      'npm run check:contrast',
    ],
    e2e: ['npm run build'],
  }
  for (const [job, commands] of Object.entries(expected)) {
    const runs = gatingRuns(workflow, job)
    assert.deepEqual(commands.filter((command) => !runs.includes(command)), [], `${job} runs every one of these`)
  }
})

// #835: the zones guard reads the backend's main. In the deploy it would let a
// zone added in the backend stop an unrelated frontend fix, so it is the PR
// gate's alone.
test('the zones guard runs in the PR gate, not in the production deploy', async () => {
  const deploy = await readWorkflow('deploy-production.yml')
  assert.ok(!deploy.includes('check-zones'), 'deploy-production does not run the zones guard')
})

test('the PR gate\'s summary job always runs and passes only when every job succeeded', async () => {
  const workflow = await readWorkflow('redesign-gate.yml')
  const lines = jobsOf(workflow).get('gate')
  assert.deepEqual(
    lines.filter((line) => setsKey('if').test(line)),
    ['    if: always()'],
    'the job always runs, and no step has a condition of its own',
  )
  assert.equal(lines.filter((line) => /^ {6}- /.test(line)).length, 1, 'the job is one step')
  assert.ok(lines.includes('          NEEDS: ${{ toJSON(needs) }}'), 'the results reach the script through the environment')
  assert.ok(lines.includes('        shell: node {0}'), 'the script is run by Node')

  // The script itself, run as the runner does: written to a file whose name
  // has no extension.
  const runAt = lines.indexOf('        run: |')
  assert.ok(runAt >= 0, 'the step has a script')
  const body = lines.slice(runAt + 1)
  assert.ok(body.length > 0 && body.every((line) => line.startsWith(' '.repeat(10))), 'the script is the last thing in the job')
  const script = body.map((line) => line.slice(10)).join('\n')
  assert.ok(!script.includes('${{'), 'no expression is pasted into the script')

  const directory = await mkdtemp(path.join(os.tmpdir(), 'stoa-redesign-gate-'))
  try {
    const file = path.join(directory, 'step')
    await writeFile(file, script)
    const passes = (needs) => {
      const env = { ...process.env }
      delete env.NEEDS
      if (needs !== undefined) env.NEEDS = typeof needs === 'string' ? needs : JSON.stringify(needs, null, 2)
      const run = spawnSync(process.execPath, [file], { env, encoding: 'utf8' })
      assert.equal(run.error, undefined)
      return run.status === 0
    }
    const jobs = neededJobs(workflow, 'gate')
    const results = (changes = {}) => Object.fromEntries(
      jobs.map((job) => [job, { result: 'success', outputs: {}, ...changes[job] }]),
    )
    assert.ok(passes(results()), 'every job succeeded')
    for (const job of jobs) {
      for (const result of ['failure', 'cancelled', 'skipped', '', null]) {
        assert.ok(!passes(results({ [job]: { result } })), `${job} is ${JSON.stringify(result)}`)
      }
    }
    assert.ok(!passes(results(Object.fromEntries(jobs.map((job) => [job, { result: 'skipped' }])))), 'every job was skipped')
    assert.ok(!passes({}), 'no results')
    assert.ok(!passes(''), 'empty results')
    assert.ok(!passes(undefined), 'results missing')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('the PR gate runs every shard of the unit tests and the dist e2e', async () => {
  const workflow = await readWorkflow('redesign-gate.yml')
  for (const [job, command] of [['unit', 'npm test'], ['e2e', 'npm run test:e2e:dist']]) {
    const lines = jobsOf(workflow).get(job)
    assert.ok(lines, `the workflow has a ${job} job`)
    const strategyAt = lines.indexOf('    strategy:')
    assert.ok(strategyAt >= 0, `${job} has a matrix`)
    const after = lines.slice(strategyAt + 1)
    const strategy = after.slice(0, after.findIndex((line) => /^ {4}\S/.test(line)))
    // Nothing else in the block: an `exclude:` would drop a shard.
    assert.deepEqual(strategy.slice(0, 2), ['      fail-fast: false', '      matrix:'])
    assert.equal(strategy.length, 3, `${job}'s matrix is the shard list and nothing else`)
    const shards = /^ {8}shard: \[(.+)\]$/.exec(strategy[2])?.[1].split(',').map(Number)
    assert.ok(shards, `${job} lists its shards as [1, 2]`)

    const runs = gatingRuns(workflow, job)
    const total = shards.length
    assert.deepEqual(shards, Array.from({ length: total }, (_, index) => index + 1), `${job} runs shards 1 to ${total}`)
    assert.deepEqual(
      runs.filter((run) => run.startsWith(command)),
      [`${command} -- --shard=\${{ matrix.shard }}/${total}`],
      `${job} splits \`${command}\` into as many shards as it runs`,
    )
  }
  const e2e = gatingRuns(workflow, 'e2e')
  const buildAt = e2e.indexOf('npm run build')
  assert.ok(buildAt >= 0 && buildAt < e2e.findIndex((run) => run.startsWith('npm run test:e2e:dist')), 'each e2e shard builds dist first')
})

test('package scripts and schema define one closed five-step Web gate', async () => {
  const packageJson = JSON.parse(await readFile(path.join(repoRoot, 'package.json'), 'utf8'))
  const schema = JSON.parse(await readFile(
    path.join(repoRoot, 'schemas/release/web-gate-run-v1.schema.json'),
    'utf8',
  ))

  assert.equal(packageJson.scripts.lint, 'eslint . --max-warnings=0')
  assert.equal(packageJson.scripts.typecheck, 'tsc -b')
  assert.equal(packageJson.scripts['test:release'], [
    'node --test',
    'tests/release/contact-backend-only.test.mjs',
    'tests/release/development-bypass-absent.test.mjs',
    'tests/release/runtime-config.test.mjs',
    'tests/release/runtime-env-projection.test.mjs',
    'tests/release/runtime-monitoring-flag.test.mjs',
    'tests/release/runtime-startup-barrier.test.mjs',
    'tests/release/served-release.test.mjs',
    'tests/release/sandbox-evidence-sources-present.test.mjs',
    'tests/release/verify-release.test.mjs',
  ].join(' '))
  assert.equal(packageJson.scripts['verify:release'], 'node ./scripts/verify-release.mjs verify')
  assert.deepEqual(STEP_DEFINITIONS, [
    {
      id: 'frontend-locked-install',
      argv: [
        'npm',
        'ci',
        '--ignore-scripts',
        '--no-audit',
        '--no-fund',
        '--include=dev',
        '--package-lock=true',
      ],
    },
    { id: 'frontend-eslint', argv: ['npm', 'run', 'lint'] },
    { id: 'frontend-typecheck', argv: ['npm', 'run', 'typecheck'] },
    { id: 'frontend-build', argv: ['npm', 'run', 'build'] },
    { id: 'web-release-contracts', argv: ['npm', 'run', 'test:release'] },
  ])
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema')
  assert.equal(schema.additionalProperties, false)
  assert.equal(schema.properties.schema.const, 'stoa.web.gate-run.v1')
  assert.equal(schema.properties.status.const, 'PASS')
  assert.ok(schema.required.includes('receiptSha256'))
  assert.deepEqual(
    schema.properties.steps.prefixItems.map((item) => item.properties.id.const),
    [
      'frontend-locked-install',
      'frontend-eslint',
      'frontend-typecheck',
      'frontend-build',
      'web-release-contracts',
    ],
  )
  assert.deepEqual(
    schema.properties.steps.prefixItems.map((item) => {
      const argvSchema = item.properties.argv.$ref
        ? schema.$defs[item.properties.argv.$ref.split('/').at(-1)]
        : item.properties.argv
      return argvSchema.prefixItems.map(({ const: value }) => value)
    }),
    STEP_DEFINITIONS.map(({ argv }) => [...argv]),
  )
  assert.equal(schema.properties.steps.items, false)
  assert.equal(schema.properties.production.additionalProperties, false)
  for (const value of Object.values(schema.properties.production.properties)) {
    assert.equal(value.const, 'NOT RUN')
  }
})

test('reviewed package scripts cannot be replaced by npx, lifecycle wrappers, or workspaces', async () => {
  const manifest = JSON.parse(await readFile(path.join(repoRoot, 'package.json'), 'utf8'))
  assert.equal(validatePackageManifest(manifest), manifest)

  const mutations = [
    (value) => { value.scripts.lint = 'npx eslint .' },
    (value) => { value.scripts.prebuild = 'node /tmp/attacker.mjs' },
    (value) => { value.scripts['preverify:release'] = 'node /tmp/attacker.mjs' },
    (value) => { value.scripts['postverify:release'] = 'node /tmp/attacker.mjs' },
    (value) => { value.scripts['test:release'] = 'node --test tests/release/*.test.mjs' },
    (value) => { value.packageManager = 'pnpm@10.0.0' },
    (value) => { value.workspaces = ['mobile'] },
  ]
  for (const mutate of mutations) {
    const value = clone(manifest)
    mutate(value)
    assert.throws(() => validatePackageManifest(value), ReleaseVerificationError)
  }
})

test('CLI accepts only verify with one absolute source-external output', posixOnly,() => {
  assert.deepEqual(parseCli(['verify', '--output', externalOutput], { repoRoot }), {
    command: 'verify',
    outputPath: externalOutput,
  })

  for (const argv of [
    [],
    ['self-test', '--output', externalOutput],
    ['verify'],
    ['verify', '--output', 'relative.json'],
    ['verify', '--output', path.join(repoRoot, '..', path.basename(repoRoot), 'receipt.json')],
    ['verify', '--output', externalOutput, '--root', '/tmp/attacker'],
    ['verify', '--output', externalOutput, '--output', '/tmp/second.json'],
  ]) {
    assert.throws(() => parseCli(argv, { repoRoot }), ReleaseVerificationError, argv.join(' '))
  }
})

test('default CLI rejects a shared output parent before inspecting source', posixOnly,() => {
  const result = spawnSync(process.execPath, [
    path.join(repoRoot, 'scripts/verify-release.mjs'),
    'verify',
    '--output',
    path.join('/tmp', `stoa-web-shared-${randomUUID()}.json`),
  ], {
    cwd: repoRoot,
    encoding: 'utf8',
    env: {
      LANG: 'C',
      LC_ALL: 'C',
      PATH: path.dirname(process.execPath),
      TZ: 'UTC',
    },
  })

  assert.equal(result.status, 2)
  assert.match(result.stderr, /OUTPUT_PARENT_UNSAFE/)
})

test('private output publication replaces stale bytes with one canonical 0600 receipt', posixOnly,async () => {
  const state = harness()
  const receipt = await verifyWebRelease({
    outputPath: externalOutput,
    repoRoot: '/snapshot/stoa-frontend',
    operations: state.operations,
  })
  const parent = await mkdtemp(path.join(os.tmpdir(), 'stoa-web-output-'))
  const output = path.join(parent, 'receipt.json')
  try {
    await writeFile(output, 'stale receipt', { mode: 0o600 })
    await invalidateWebGateOutput(output, repoRoot)
    await publishWebGateReceipt(output, receipt, repoRoot)

    const metadata = await lstat(output)
    const serialized = await readFile(output, 'utf8')
    const parsed = JSON.parse(serialized)
    assert.equal(metadata.isFile(), true)
    assert.equal(metadata.isSymbolicLink(), false)
    assert.equal(metadata.nlink, 1)
    assert.equal(metadata.mode & 0o777, 0o600)
    assert.equal(serialized, `${JSON.stringify(parsed)}\n`)
    assert.equal(validateWebGateReceipt(parsed), parsed)
  } finally {
    await rm(parent, { force: true, recursive: true })
  }
})

test('output publication rejects symlinked or non-private parents', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'stoa-web-parent-'))
  const privateParent = path.join(root, 'private')
  const linkedParent = path.join(root, 'linked')
  try {
    await mkdir(privateParent, { mode: 0o700 })
    await symlink(privateParent, linkedParent, 'dir')
    await expectPolicyFailure(
      invalidateWebGateOutput(path.join(linkedParent, 'receipt.json'), repoRoot),
      'OUTPUT_PARENT_UNSAFE',
    )
    await chmod(privateParent, 0o755)
    await expectPolicyFailure(
      invalidateWebGateOutput(path.join(privateParent, 'receipt.json'), repoRoot),
      'OUTPUT_PARENT_UNSAFE',
    )
  } finally {
    await rm(root, { force: true, recursive: true })
  }
})

test('command environment is deterministic and drops ambient execution and build configuration', posixOnly,() => {
  const environment = buildCommandEnvironment({
    ambient: {
      AWS_SECRET_ACCESS_KEY: 'secret',
      INIT_CWD: '/tmp/attacker-cwd',
      LD_PRELOAD: '/tmp/attacker.so',
      NODE_ENV: 'production',
      NODE_OPTIONS: '--require=/tmp/attacker.cjs',
      NODE_PATH: '/tmp/attacker-modules',
      NPM_CONFIG_USERCONFIG: '/tmp/attacker.npmrc',
      npm_lifecycle_event: 'postinstall',
      npm_config_globalconfig: '/tmp/global-attacker.npmrc',
      VITE_CONTACT_PROVIDER_KEY: 'secret',
      VITE_ENABLE_FRONTEND_MONITORING: 'true',
    },
    nodeBinDirectory: '/node-20/bin',
    repoRoot: '/snapshot/stoa-frontend',
    tempRoot: '/tmp/stoa-web-run',
  })

  assert.deepEqual(environment, {
    CI: 'true',
    HOME: '/tmp/stoa-web-run/home',
    LANG: 'C',
    LC_ALL: 'C',
    NPM_CONFIG_GLOBALCONFIG: '/tmp/stoa-web-run/npm-globalrc',
    NPM_CONFIG_USERCONFIG: '/tmp/stoa-web-run/npm-userrc',
    NO_COLOR: '1',
    PATH: [
      '/node-20/bin',
      '/snapshot/stoa-frontend/node_modules/.bin',
    ].join(path.delimiter),
    TMPDIR: '/tmp/stoa-web-run/tmp',
    TZ: 'UTC',
    npm_config_cache: '/tmp/stoa-web-run/npm-cache',
    npm_config_script_shell: '/bin/sh',
  })
  assert.doesNotMatch(
    JSON.stringify(environment),
    /secret|attacker|VITE_|AWS_|NODE_ENV|NODE_OPTIONS|NODE_PATH|PRELOAD|lifecycle|INIT_CWD/,
  )
  assert.notEqual(
    environment.NPM_CONFIG_GLOBALCONFIG,
    environment.NPM_CONFIG_USERCONFIG,
    'npm rejects loading one path as both the global and user config',
  )
})

test('the verifier runs only the exact ordered local Web commands', async () => {
  const state = harness()
  const receipt = await verifyWebRelease({
    outputPath: externalOutput,
    repoRoot: '/snapshot/stoa-frontend',
    operations: state.operations,
  })

  assert.deepEqual(state.calls, STEP_DEFINITIONS)
  assert.deepEqual(receipt.steps.map(({ id, argv }) => ({ id, argv })), STEP_DEFINITIONS)
  assert.deepEqual(receipt.counts, { total: 5, passed: 5, failed: 0, omitted: 0 })
  assert.deepEqual(receipt.production, {
    infrastructure: 'NOT RUN',
    deploy: 'NOT RUN',
    smoke: 'NOT RUN',
    rollback: 'NOT RUN',
  })
  assert.equal(receipt.status, 'PASS')
  assert.match(receipt.receiptSha256, /^[0-9a-f]{64}$/)
  assert.equal(state.invalidations, 1)
  assert.equal(state.published.length, 1)
  assert.deepEqual(state.published[0], receipt)
})

test('the locked install cannot add a local node, npm, or npx runtime shim', async () => {
  const states = executionCheckouts()
  states[3] = checkout({ nodeModules: 'directory', runtimeShims: ['node'] })
  const state = harness({ checkoutStates: states })

  await expectPolicyFailure(verifyWebRelease({
    outputPath: externalOutput,
    repoRoot: '/snapshot/stoa-frontend',
    operations: state.operations,
  }), 'RUNTIME_SHIM_PRESENT')

  assert.deepEqual(state.calls.map(({ id }) => id), ['frontend-locked-install'])
  assert.equal(state.published.length, 0)
})

test('the locked install must create an ordinary node_modules directory', async () => {
  const states = executionCheckouts()
  states[3] = checkout()
  const state = harness({ checkoutStates: states })

  await expectPolicyFailure(verifyWebRelease({
    outputPath: externalOutput,
    repoRoot: '/snapshot/stoa-frontend',
    operations: state.operations,
  }), 'NODE_MODULES_INVALID')
  assert.equal(state.published.length, 0)
})

test('receipt stores output hashes and counts without diagnostics or environment values', async () => {
  const secret = 'AWS_SECRET_ACCESS_KEY=must-not-be-serialized'
  const state = harness({
    commandResults: new Map([[
      'frontend-eslint',
      { exitCode: 0, stdout: Buffer.from(secret), stderr: Buffer.from('private stderr') },
    ]]),
  })
  const receipt = await verifyWebRelease({
    outputPath: externalOutput,
    repoRoot: '/snapshot/stoa-frontend',
    operations: state.operations,
  })
  const serialized = JSON.stringify(receipt)

  assert.doesNotMatch(serialized, /must-not-be-serialized|private stderr|private stdout/)
  assert.doesNotMatch(serialized, /environment|process\.env|VITE_/i)
  for (const step of receipt.steps) {
    assert.match(step.stdoutSha256, /^[0-9a-f]{64}$/)
    assert.match(step.stderrSha256, /^[0-9a-f]{64}$/)
    assert.deepEqual(Object.keys(step), [
      'id', 'argv', 'status', 'exitCode', 'counts', 'stdoutSha256', 'stderrSha256',
    ])
  }
  assert.equal(validateWebGateReceipt(receipt), receipt)
})

test('whole-receipt digest rejects tampering with otherwise valid bound evidence', async () => {
  const state = harness()
  const receipt = await verifyWebRelease({
    outputPath: externalOutput,
    repoRoot: '/snapshot/stoa-frontend',
    operations: state.operations,
  })
  const tampered = clone(receipt)
  tampered.artifact.treeSha256 = sha('f')

  assert.throws(
    () => validateWebGateReceipt(tampered),
    (error) => error instanceof ReleaseVerificationError
      && error.code === 'RECEIPT_DIGEST_MISMATCH',
  )
})

test('wrong runtime, warm trees, alternate locks, and native roots fail before execution', async () => {
  const cases = [
    ['NODE_MAJOR_UNSUPPORTED', { runtime: { node: '22.1.0' } }],
    ['NODE_MODULES_PRESENT', { checkout: checkout({ nodeModules: 'directory' }) }],
    ['NODE_MODULES_PRESENT', { checkout: checkout({ nodeModules: 'symlink' }) }],
    ['DIST_PRESENT', { checkout: checkout({ dist: 'directory' }) }],
    ['ALTERNATE_LOCK_PRESENT', { checkout: checkout({ alternateLocks: ['pnpm-lock.yaml'] }) }],
    ['NATIVE_SOURCE_PRESENT', { checkout: checkout({ nativeRoots: ['ios'] }) }],
    ['PROJECT_NPMRC_PRESENT', { checkout: checkout({ projectNpmrc: 'file' }) }],
  ]

  for (const [code, options] of cases) {
    const state = harness(options)
    await expectPolicyFailure(verifyWebRelease({
      outputPath: externalOutput,
      repoRoot: '/snapshot/stoa-frontend',
      operations: state.operations,
    }), code)
    assert.deepEqual(state.calls, [], code)
    assert.equal(state.published.length, 0, code)
    assert.equal(state.invalidations, 1, code)
  }
})

test('missing or drifting committed inputs fail closed without publication', async () => {
  const cases = [
    ['PACKAGE_LOCK_MISSING', { checkout: checkout({ packageLock: null }) }],
    ['PACKAGE_LOCK_DRIFT', {
      checkoutStates: [
        checkout(),
        checkout(),
        checkout(),
        checkout({
          nodeModules: 'directory',
          packageLock: { bytes: 201, sha256: sha('9') },
        }),
      ],
    }],
    ['SOURCE_TREE_DRIFT', {
      checkoutStates: [
        checkout(),
        checkout(),
        checkout(),
        checkout({ nodeModules: 'directory', sourceTreeSha256: sha('8') }),
      ],
    }],
  ]

  for (const [code, options] of cases) {
    const state = harness(options)
    await expectPolicyFailure(verifyWebRelease({
      outputPath: externalOutput,
      repoRoot: '/snapshot/stoa-frontend',
      operations: state.operations,
    }), code)
    assert.equal(state.published.length, 0, code)
  }
})

test('initial source capture and final source/artifact brackets reject torn state', async () => {
  const cases = [
    ['CHECKOUT_DRIFT', {
      checkoutStates: [checkout(), checkout({ packageJson: { bytes: 101, sha256: sha('8') } })],
    }],
    ['SOURCE_TREE_DRIFT', {
      checkoutStates: [
        checkout(),
        checkout(),
        checkout(),
        checkout({ nodeModules: 'directory', sourceTreeSha256: sha('8') }),
      ],
    }],
    ['ARTIFACT_DRIFT', {
      artifactStates: [artifact(), artifact({ treeSha256: sha('8') })],
    }],
    ['SOURCE_TREE_DRIFT', (() => {
      const states = executionCheckouts()
      states[12] = checkout({
        nodeModules: 'directory',
        dist: 'directory',
        sourceTreeSha256: sha('8'),
      })
      return { checkoutStates: states }
    })()],
    ['ARTIFACT_DRIFT', {
      artifactStates: [artifact(), artifact(), artifact({ treeSha256: sha('8') })],
    }],
    ['SOURCE_TREE_DRIFT', {
      checkoutStates: [
        ...executionCheckouts(),
        checkout({
          nodeModules: 'directory',
          dist: 'directory',
          sourceTreeSha256: sha('8'),
        }),
      ],
    }],
    ['ARTIFACT_DRIFT', {
      artifactStates: [
        artifact(),
        artifact(),
        artifact(),
        artifact({ treeSha256: sha('8') }),
      ],
    }],
  ]

  for (const [code, options] of cases) {
    const state = harness(options)
    await expectPolicyFailure(verifyWebRelease({
      outputPath: externalOutput,
      repoRoot: '/snapshot/stoa-frontend',
      operations: state.operations,
    }), code)
    assert.equal(state.published.length, 0, code)
  }
})

test('a failed or malformed command cannot become a partial PASS', async () => {
  for (const result of [
    { exitCode: 1, stdout: Buffer.alloc(0), stderr: Buffer.from('lint failed') },
    { exitCode: 0, stdout: 'not bytes', stderr: Buffer.alloc(0) },
  ]) {
    const state = harness({
      commandResults: new Map([['frontend-eslint', result]]),
    })
    await expectPolicyFailure(verifyWebRelease({
      outputPath: externalOutput,
      repoRoot: '/snapshot/stoa-frontend',
      operations: state.operations,
    }), result.exitCode === 0 ? 'COMMAND_RESULT_INVALID' : 'COMMAND_FAILED')
    assert.deepEqual(state.calls.map(({ id }) => id), [
      'frontend-locked-install',
      'frontend-eslint',
    ])
    assert.equal(state.published.length, 0)
  }
})

test('source maps and compile-time contact or monitoring configuration fail artifact inspection', async () => {
  for (const [code, badArtifact] of [
    ['SOURCE_MAP_PRESENT', artifact({ sourceMaps: ['assets/app.js.map'] })],
    ['FORBIDDEN_BUILD_CONFIGURATION', artifact({
      forbiddenMatches: [{ path: 'assets/app.js', rule: 'VITE_CONTACT_' }],
    })],
  ]) {
    const state = harness({ artifact: badArtifact })
    await expectPolicyFailure(verifyWebRelease({
      outputPath: externalOutput,
      repoRoot: '/snapshot/stoa-frontend',
      operations: state.operations,
    }), code)
    assert.equal(state.published.length, 0)
  }
})

test('closed receipt validation rejects unknown, omitted, reordered, and synthetic PASS fields', async () => {
  const state = harness()
  const receipt = await verifyWebRelease({
    outputPath: externalOutput,
    repoRoot: '/snapshot/stoa-frontend',
    operations: state.operations,
  })
  const mutations = [
    (value) => { value.extra = true },
    (value) => { value.steps.pop() },
    (value) => { [value.steps[0], value.steps[1]] = [value.steps[1], value.steps[0]] },
    (value) => { value.steps[0].argv = ['npx', 'eslint', '.'] },
    (value) => { value.steps[0].exitCode = 1 },
    (value) => { value.counts.passed = 4 },
    (value) => { value.production.deploy = 'PASS' },
    (value) => { value.environment = { TOKEN: 'secret' } },
  ]

  for (const mutate of mutations) {
    const value = clone(receipt)
    mutate(value)
    assert.throws(() => validateWebGateReceipt(value), ReleaseVerificationError)
  }
})
