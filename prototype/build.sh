#!/bin/sh
{ cat shell.html; echo "<script>"; cat engine.js pins.js solver.js app.js views.js map.js board.js print.js loc.js master.js main.js | grep -v '^if (typeof module'; echo "</script>"; } > zaiko-haisha-sys.html

