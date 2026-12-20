// Terminal detectors. To add one, drop a file in this folder and list it here. See CONTRIBUTING.md.
module.exports = [
  require('./exit'),
  require('./prompt'),
  require('./keywords'),
  require('./errors'),
  require('./tests'),
  require('./silence'),
  require('./progress'),
  require('./resources'),
];
