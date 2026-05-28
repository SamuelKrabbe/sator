import { FiUsers, FiHome, FiUser } from 'react-icons/fi';
import { MdOutlineGrass } from "react-icons/md";
import { LuHandshake } from 'react-icons/lu';
import { type IconType } from "react-icons";

export interface NavItem {
    label: string;
    path: string;
    icon: IconType;
    section?: string;
}

export const NAV_ITEMS: NavItem[] = [
    { label: "Visão geral", path: "/", icon: FiHome, section: "Principal" },
    { label: "Usuários", path: "/users", icon: FiUsers, section: "Gestão" },
    { label: "Cultivares", path: "/cultivars", icon: MdOutlineGrass, section: "Gestão" },
    { label: "Parceiros", path: "/partners", icon: LuHandshake, section: "Gestão" },
    { label: "Perfil", path: "/profile", icon: FiUser, section: "mobile" },
];
