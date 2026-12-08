import { afterAll } from "vitest";
import { dropTestDatabases } from "./postgres-for-tests";
import { setPasswordCostForTests } from "@/server/auth/password";

// Real passwords use scrypt N=32768 (~80 ms). Tests hash hundreds of passwords, so they use a cheap cost.
setPasswordCostForTests({ N: 1024, r: 8, p: 1 });
process.env.AUTH_SECRET = "test-secret-test-secret-test-secret-test-secret";

afterAll(dropTestDatabases);
