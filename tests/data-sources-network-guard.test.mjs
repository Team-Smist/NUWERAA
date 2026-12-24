import test from "node:test";
import assert from "node:assert/strict";

import { isBlockedNetworkAddress } from "../packages/shared/dist/index.js";

test("isBlockedNetworkAddress allows global public IPv4 and IPv6 addresses", () => {
  assert.equal(isBlockedNetworkAddress("8.8.8.8"), false);
  assert.equal(isBlockedNetworkAddress("1.1.1.1"), false);
  assert.equal(isBlockedNetworkAddress("2606:4700::1111"), false);
  assert.equal(isBlockedNetworkAddress("2001:4860:4860::8888"), false);
});

test("isBlockedNetworkAddress blocks loopback, private, link-local, multicast, reserved and unspecified addresses", () => {
  assert.equal(isBlockedNetworkAddress("127.0.0.1"), true);
  assert.equal(isBlockedNetworkAddress("10.0.0.1"), true);
  assert.equal(isBlockedNetworkAddress("192.168.1.1"), true);
  assert.equal(isBlockedNetworkAddress("169.254.169.254"), true);
  assert.equal(isBlockedNetworkAddress("224.0.0.1"), true);
  assert.equal(isBlockedNetworkAddress("240.0.0.1"), true);
  assert.equal(isBlockedNetworkAddress("0.0.0.0"), true);
  assert.equal(isBlockedNetworkAddress("::1"), true);
  assert.equal(isBlockedNetworkAddress("fe80::1"), true);
  assert.equal(isBlockedNetworkAddress("fc00::1"), true);
  assert.equal(isBlockedNetworkAddress("ff02::1"), true);
  assert.equal(isBlockedNetworkAddress("::"), true);
});

test("isBlockedNetworkAddress blocks IPv4-mapped IPv6 addresses", () => {
  assert.equal(isBlockedNetworkAddress("::ffff:127.0.0.1"), true);
  assert.equal(isBlockedNetworkAddress("::ffff:8.8.8.8"), true);
});

test("isBlockedNetworkAddress rejects invalid or unsafe input", () => {
  assert.equal(isBlockedNetworkAddress(""), true);
  assert.equal(isBlockedNetworkAddress("localhost"), true);
  assert.equal(isBlockedNetworkAddress("1.2.3.4.5"), true);
  assert.equal(isBlockedNetworkAddress("256.1.1.1"), true);
  assert.equal(isBlockedNetworkAddress("::1::2"), true);
  assert.equal(isBlockedNetworkAddress("fe80::1%eth0"), true);
  assert.equal(isBlockedNetworkAddress("[::1]"), true);
});
