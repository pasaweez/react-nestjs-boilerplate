import { NewPlace } from "@rnb/contracts";
document.getElementById("app")!.textContent = JSON.stringify(NewPlace.safeParse({ name: "Home", lat: 13.7, lon: 100.5 }).success);
