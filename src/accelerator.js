// Shared by the strip and the settings window: show a shortcut nicely, and turn a key press into an Electron accelerator.
window.Accel = (() => {
  const isMac = navigator.platform.startsWith('Mac');
  const pretty = k => !k ? 'no shortcut' : !isMac ? k.replace('CommandOrControl', 'Ctrl') :
    k.replace(/CommandOrControl\+|Command\+/, '⌘').replace('Control+', '⌃').replace('Alt+', '⌥').replace('Shift+', '⇧');
  const KEYS = { Space: 'Space', Enter: 'Return', Tab: 'Tab', Backspace: 'Backspace', ArrowUp: 'Up', ArrowDown: 'Down',
    ArrowLeft: 'Left', ArrowRight: 'Right', Period: '.', Comma: ',', Slash: '/', Semicolon: ';', Quote: "'",
    BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`' };
  function toAccelerator(e) {
    const key = KEYS[e.code] || e.code.match(/^(?:Key|Digit)(.)$/)?.[1] || e.code.match(/^F\d{1,2}$/)?.[0];
    if (!key) return null;
    const mods = [e.metaKey && (isMac ? 'Command' : 'Super'), e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean);
    if (!mods.length && !/^F\d/.test(key)) return null;
    return [...mods, key].join('+');
  }
  return { pretty, toAccelerator };
})();
