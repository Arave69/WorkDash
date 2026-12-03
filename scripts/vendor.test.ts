import { describe, expect, it } from "vitest";
import { packageClosure } from "./vendor";

const lock = {
  packages: {
    pandas: { file_name: "pandas.whl", sha256: "a", depends: ["numpy", "python-dateutil"] },
    numpy: { file_name: "numpy.whl", sha256: "b", depends: [] },
    "python-dateutil": { file_name: "dateutil.whl", sha256: "c", depends: ["six"] },
    six: { file_name: "six.whl", sha256: "d", depends: [] },
  },
};

describe("packageClosure", () => {
  it("closure includes transitive deps", () => {
    const out = packageClosure(lock, ["pandas", "numpy"]);
    expect(out.map((p) => p.file_name).sort()).toEqual(["dateutil.whl", "numpy.whl", "pandas.whl", "six.whl"]);
  });
  it("unknown package throws", () => {
    expect(() => packageClosure(lock, ["nope"])).toThrow(/nope/);
  });
});
