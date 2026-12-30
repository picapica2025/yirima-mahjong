import React from "react";
import { createRoot } from "react-dom/client";
import Home from "../app/home";
import "../app/globals.css";
import "../app/parlor.css";
import "../app/gilt.css";
import "../app/ivory.css";
import "../app/studio.css";
import "../app/calls.css";

createRoot(document.getElementById("root")!).render(<Home invited={new URLSearchParams(location.search).has("room")}/>);
