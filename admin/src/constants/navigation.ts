import {
    MdHandshake, MdLocalOffer, MdKey, MdStraighten, MdGrass, MdGroup, MdAccountCircle,
    MdOutlineHandshake, MdOutlineLocalOffer, MdOutlineKey, MdOutlineStraighten, MdOutlineGrass,
    MdOutlineGroup, MdOutlineAccountCircle, MdCallToAction, MdOutlineCallToAction,
    MdRequestQuote, MdOutlineRequestQuote, MdInsights, MdOutlineInsights,
} from 'react-icons/md';
import { type IconType } from "react-icons";
import { type DictKey } from "@/i18n";

export interface NavItem {
    labelKey: DictKey;
    path: string;
    /** O M3 marca o destino ativo com o glifo preenchido e os outros com o
        contornado, então toda variante precisa dos dois. */
    icon: IconType;
    iconActive: IconType;
    section?: string;
    /** A barra inferior do M3 comporta no máximo cinco destinos; o resto fica no painel de conta. */
    inMobileBar?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
    { labelKey: "nav.partners", path: "/partners", icon: MdOutlineHandshake, iconActive: MdHandshake, section: "management" },
    { labelKey: "nav.brands", path: "/brands", icon: MdOutlineLocalOffer, iconActive: MdLocalOffer, section: "management" },
    { labelKey: "nav.codes", path: "/codes", icon: MdOutlineKey, iconActive: MdKey, section: "management" },
    { labelKey: "nav.standards", path: "/standards", icon: MdOutlineStraighten, iconActive: MdStraighten, section: "management" },
    { labelKey: "nav.cultivars", path: "/cultivars", icon: MdOutlineGrass, iconActive: MdGrass, section: "management" },
    { labelKey: "nav.users", path: "/users", icon: MdOutlineGroup, iconActive: MdGroup, section: "management", inMobileBar: false },
    { labelKey: "nav.footer", path: "/footer", icon: MdOutlineCallToAction, iconActive: MdCallToAction, section: "management", inMobileBar: false },
    { labelKey: "nav.negotiations", path: "/reports/negotiations", icon: MdOutlineRequestQuote, iconActive: MdRequestQuote, section: "reports", inMobileBar: false },
    { labelKey: "nav.usage", path: "/reports/usage", icon: MdOutlineInsights, iconActive: MdInsights, section: "reports", inMobileBar: false },
    { labelKey: "nav.profile", path: "/profile", icon: MdOutlineAccountCircle, iconActive: MdAccountCircle, section: "mobile", inMobileBar: false },
];

export type NavMatch = 'exact' | 'child' | null;

/** Uma página de registro (/partners/:id) mantém aceso o destino da lista; a barra final impede
    /partnersX de casar com /partners. */
export function matchNavItem(pathname: string, item: NavItem): NavMatch {
    if (pathname === item.path) return 'exact';
    return pathname.startsWith(`${item.path}/`) ? 'child' : null;
}

/** O WAI-ARIA reserva "page" para a própria página; uma página filha só está dentro do destino. */
export function navAriaCurrent(match: NavMatch): 'page' | 'true' | undefined {
    if (match === 'exact') return 'page';
    return match === 'child' ? 'true' : undefined;
}
