import { FiUser } from 'react-icons/fi';
import { MdOutlineGrass } from "react-icons/md";
import { LuCalculator, LuColumns3 } from 'react-icons/lu';
import { type IconType } from "react-icons";

export interface NavItem {
    label: string;
    path: string;
    icon: IconType;
}

export const NAV_ITEMS: NavItem[] = [
    { label: "Calcuradora", path: "/", icon: LuCalculator },
    { label: "Cultivares", path: "/cultivars", icon: MdOutlineGrass },
    { label: "Comparação", path: "/comparison", icon: LuColumns3 },
    { label: "Perfil", path: "/profile", icon: FiUser },
];
