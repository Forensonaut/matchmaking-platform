import {strict as assert} from "node:assert";
import {test} from "node:test";
import {normalizeIdentity,isOtp,authErrorMessage} from "../lib/auth-flow";
test("normalizes email and international phone",()=>{
 assert.equal(normalizeIdentity("email","  User@Example.COM "),"user@example.com");
 assert.equal(normalizeIdentity("phone","+44 7700 900000"),"+447700900000");
 assert.equal(normalizeIdentity("phone","07700900000"),null);
 assert.equal(normalizeIdentity("email","not-an-email"),null);
});
test("only numeric codes are accepted and errors are actionable",()=>{
 assert.equal(isOtp("123456"),true);
 assert.equal(isOtp("12345"),false);
 assert.equal(isOtp("abcdef"),false);
 assert.match(authErrorMessage({code:"otp_expired"}),/expired/);
 assert.match(authErrorMessage({status:429}),/Too many/);
});
