// How the keychain hangs when nothing moves. Worked out while the site is built, so visitors don't wait for it.
import { hang } from "./charms";

export const rest = hang().pose();
