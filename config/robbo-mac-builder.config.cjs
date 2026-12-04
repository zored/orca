const upstream = require('./electron-builder.config.cjs')

const identity = process.env.CSC_NAME
if (!identity || !/^[0-9a-f]{40}$/i.test(identity)) {
  throw new Error('CSC_NAME must be the fork signing certificate fingerprint')
}

module.exports = {
  ...upstream,
  appId: 'dev.robbo.orca',
  publish: null,
  forceCodeSigning: true,
  mac: {
    ...upstream.mac,
    artifactName: 'orca-macos-${arch}.${ext}',
    identity,
    hardenedRuntime: false,
    preAutoEntitlements: false,
    timestamp: 'none',
    notarize: false
  }
}
