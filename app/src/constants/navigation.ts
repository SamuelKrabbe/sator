import {
    MdCalculate, MdBalance, MdGrass,
    MdOutlineCalculate, MdOutlineBalance, MdOutlineGrass,
} from 'react-icons/md';
import { type IconType } from "react-icons";
import { type DictKey } from "@/i18n";

export interface NavItem {
    labelKey: DictKey;
    path: string;
    /** O M3 marca o destino ativo com o glifo preenchido e os demais com o contornado,
     * então toda variante precisa dos dois. */
    icon: IconType;
    iconActive: IconType;
}

// A calculadora fica no meio: é o destino ao qual se volta entre os outros dois, e
// no celular o centro é o mais fácil de alcançar.
export const NAV_ITEMS: NavItem[] = [
    { labelKey: "nav.comparison", path: "/comparison", icon: MdOutlineBalance, iconActive: MdBalance },
    { labelKey: "nav.calculator", path: "/", icon: MdOutlineCalculate, iconActive: MdCalculate },
    { labelKey: "nav.cultivars", path: "/cultivars", icon: MdOutlineGrass, iconActive: MdGrass },
];

// O rail se lê de cima para baixo e não tem polegar a favorecer: ali o destino principal
// vem primeiro.
export const RAIL_ITEMS: NavItem[] = [
    ...NAV_ITEMS.filter((item) => item.path === "/"),
    ...NAV_ITEMS.filter((item) => item.path !== "/"),
];
