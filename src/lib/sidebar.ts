import type {Href} from 'expo-router';

import type {User} from '@/services/api';

/**
 * Sidebar menu, following the role rules of the web sidebar
 * (aergas: resources/views/layouts/sidebar.blade.php).
 *
 * - `href`: screen in the app.
 * - `webPath`: not in the app yet; opens that page of the web app instead.
 */
export type SidebarItem = {
    key: string;
    label: string;
    /** Font Awesome 6 icon name. */
    icon: string;
    href?: Href;
    webPath?: string;
};

export type SidebarSection = {
    title?: string;
    items: SidebarItem[];
};

function roleChecker(user: User) {
    const roles = new Set(user.active_roles);
    return (...allowed: string[]) => allowed.some((r) => roles.has(r));
}

export function buildSidebar(user: User): SidebarSection[] {
    const has = roleChecker(user);
    const main: SidebarItem[] = [];

    // The app opens on the module menu, so every account gets it (the web shows
    // it only to field roles because admins land on the dashboard there).
    main.push({key: 'modules', label: 'Pilih Modul', icon: 'table-cells-large', href: '/'});


    if (has('admin', 'sk', 'sr', 'gas_in', 'cgp', 'tracer', 'super_admin', 'customer_inputer')) {
        main.push({
            key: 'customers',
            label: 'Data Calon Pelanggan',
            icon: 'users',
            href: '/customers',
        });
    }

    const modules: SidebarItem[] = [];
    if (has('sk', 'tracer', 'admin', 'super_admin')) {
        modules.push({key: 'sk', label: 'SK Form', icon: 'fire', href: {pathname: '/page/[key]', params: {key: 'sk'}}});
    }
    if (has('sr', 'tracer', 'admin', 'super_admin')) {
        modules.push({
            key: 'sr',
            label: 'SR Form',
            icon: 'house-user',
            href: {pathname: '/page/[key]', params: {key: 'sr'}},
        });
    }
    if (has('gas_in', 'tracer', 'admin', 'super_admin')) {
        modules.push({
            key: 'gas_in',
            label: 'Gas In Form',
            icon: 'gas-pump',
            href: {pathname: '/page/[key]', params: {key: 'gas_in'}},
        });
    }

    const management: SidebarItem[] = [];
    if (has('super_admin')) {
        management.push({
            key: 'projects',
            label: 'Proyek',
            icon: "diagram-project",
            href: '/projects',

        })
    }

    // Roles allowed to search customers (validate-reff); the others would always get 403.
    if (has('sk', 'sr', 'gas_in', 'cgp', 'tracer', 'customer_inputer', 'admin', 'super_admin')) {
        management.push({key: 'offline', label: 'Data Offline', icon: 'cloud-arrow-up', href: '/offline'});
    }

    const sections: SidebarSection[] = [{items: main}];
    if (modules.length) sections.push({title: 'MODULES', items: modules});
    if (management.length) sections.push({title: 'Management', items: management});
    return sections;
}

/** Bottom block of the sidebar, same for every account (as on the web). */
export const sidebarFooter: SidebarItem[] = [
    {key: 'profile', label: 'My Profile', icon: 'user', href: '/profile'},
    {key: 'tasks', label: 'Tugas Anda', icon: 'file-signature', href: '/tasks'},
    {key: 'device', label: 'Izin Aplikasi', icon: 'mobile-screen', href: '/device'},
];

/** Readable role label, as on the web: "gas_in" -> "Gas in". */
export function roleLabel(role: string): string {
    const s = role.replace(/_/g, ' ');
    return s.charAt(0).toUpperCase() + s.slice(1);
}
