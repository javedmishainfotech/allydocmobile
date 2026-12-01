#!/usr/bin/env node
/**
 * Xcode 26.2+ / Swift 6.2 rejects withEncodedValue in expo-modules-jsi:
 *   error: sending 'slot' risks causing data races
 * Upstream fix: expo/expo#54073 (UncheckedSendable wrap). Apply until a
 * published expo-modules-jsi release includes it.
 */
const fs = require('fs');
const path = require('path');

const target = path.join(
  __dirname,
  '..',
  'node_modules/expo-modules-jsi/apple/Sources/ExpoModulesJSI/Runtime/Values/JavaScriptObject.swift',
);

if (!fs.existsSync(target)) {
  console.warn('[patch-expo-modules-jsi-swift] skip: file missing');
  process.exit(0);
}

const original = fs.readFileSync(target, 'utf8');
if (original.includes('let slotPointer = UncheckedSendable(slot)')) {
  console.log('[patch-expo-modules-jsi-swift] already applied');
  process.exit(0);
}

const from = `    // The isolated closure below runs synchronously on this thread.
    nonisolated(unsafe) let slot = buffer.baseAddress!
    expo.emplaceUndefined(slot)
    defer {
      expo.destroyValues(slot, 1)
    }
    // The runtime can't be deallocated during a call on its JavaScript thread, so it's borrowed without
    // a retain.
    try runtime._withUnsafeGuaranteedRef { runtime in
      try JavaScriptActor.assumeIsolated {
        try encode(JavaScriptValue.Slot(slot), runtime)
      }
    }`;

const to = `    // The isolated closure below runs synchronously on this thread.
    let slot = buffer.baseAddress!
    // \`UncheckedSendable\` and not a \`nonisolated(unsafe) let\`: the pointer becomes task-isolated by
    // crossing the \`_withUnsafeGuaranteedRef\` closure, and a \`JavaScriptActor\`-isolated closure cannot
    // capture a task-isolated pointer.
    let slotPointer = UncheckedSendable(slot)
    expo.emplaceUndefined(slot)
    defer {
      expo.destroyValues(slot, 1)
    }
    // The runtime can't be deallocated during a call on its JavaScript thread, so it's borrowed without
    // a retain.
    try runtime._withUnsafeGuaranteedRef { runtime in
      try JavaScriptActor.assumeIsolated {
        try encode(JavaScriptValue.Slot(slotPointer.value), runtime)
      }
    }`;

if (!original.includes(from)) {
  console.warn(
    '[patch-expo-modules-jsi-swift] pattern not found — package may already be fixed or changed',
  );
  process.exit(0);
}

fs.writeFileSync(target, original.replace(from, to));
console.log('[patch-expo-modules-jsi-swift] patched JavaScriptObject.swift');
