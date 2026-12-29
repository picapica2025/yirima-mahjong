import React from "react";
import { createRoot } from "react-dom/client";
import Home from "../app/home";
import "../app/globals.css";
import "../app/parlor.css";
import "../app/gilt.css";

createRoot(document.getElementById("root")!).render(<Home invited={new URLSearchParams(location.search).has("room")}/>);
