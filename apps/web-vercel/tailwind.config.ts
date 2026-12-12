import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}","./components/**/*.{ts,tsx}"],
  theme: { extend: {
    colors: { ink:"#14201a", leaf:{50:"#f0f7f1",100:"#dcefe0",500:"#1e7a46",600:"#17613a",700:"#124d2e"}, marigold:{400:"#f2b33d",500:"#e69a12"} },
    fontFamily: { sans: ["system-ui","-apple-system","Segoe UI","Roboto","Noto Sans","sans-serif"] },
  }},
  plugins: [],
};
export default config;
