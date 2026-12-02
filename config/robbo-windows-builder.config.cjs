const upstream = require('./electron-builder.config.cjs')

module.exports = {
  ...upstream,
  appId: 'dev.robbo.orca',
  publish: null,
  win: {
    ...upstream.win,
    artifactName: 'orca-windows-x64.${ext}',
    signExecutable: false,
    signtoolOptions: {}
  },
  nsis: {
    ...upstream.nsis,
    artifactName: 'orca-windows-x64-setup.${ext}'
  }
}
