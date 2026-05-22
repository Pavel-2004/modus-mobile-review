/** App version + EAS Update runtime (bare workflow: both must be plain strings, same value). */
const { version } = require('./package.json');
const app = require('./app.json');

module.exports = { expo: { ...app.expo, version, runtimeVersion: version } };
