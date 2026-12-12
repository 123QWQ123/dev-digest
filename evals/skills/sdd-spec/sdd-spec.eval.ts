import { describeSkill, runSkillCases } from "../../src/index.js";
import { cases } from "./sdd-spec.cases.js";

describeSkill("sdd-spec", () => runSkillCases("sdd-spec", cases));
