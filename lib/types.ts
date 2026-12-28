export interface EggSummary {
    slug: string;
    name: string;
    description: string;
    source_path: string;
    display_path: string;
    filename: string;
    download_url: string;
    source_url: string;
    category: string;
    steam: string;
    data_runtimes: string;
    runtime_labels: string[];
    runtimes: string[];
    ports_summary: string;
    variables_count: number;
    images_count: number;
    size: string;
    updated_at: string;
    data_text: string;
}

export interface DockerImage {
    label: string;
    image: string;
}

export interface EggVariable {
    name: string;
    description: string;
    env_variable: string;
    default_value: string;
    user_viewable: boolean;
    user_editable: boolean;
    rules: string;
    field_type: string;
}

export interface EggFeature {
    code: string;
    label: string;
    description: string;
}

export interface EggSpec {
    slug: string;
    name: string;
    description: string;
    author: string;
    exported_at: string;
    filename: string;
    source_path: string;
    display_path: string;
    source_url: string;
    download_url: string;
    issue_url: string;
    category: string;
    steam: string | null;
    steam_filter: string;
    steam_app: string | null;
    docker_images: DockerImage[];
    runtime_labels: string[];
    runtimes: string[];
    data_runtimes: string;
    data_text: string;
    port: string;
    installer_image: string;
    install_entrypoint: string;
    install_script: string;
    install_script_lines: number;
    features: EggFeature[];
    startup: string;
    stop: string;
    done: string;
    config_files: Record<string, unknown>;
    logs: Record<string, unknown>;
    file_denylist: string[];
    variables: EggVariable[];
    ports: { name: string; ports: string }[];
    ports_summary: string;
    ports_summary_short: string;
    readme: string;
    changes: { sha: string; url: string; title: string; time: string; date: string; author: string; short_sha: string }[];
    changes_url: string;
    updated_at: string;
    size: string;
}

export interface EggsMeta {
    generated_at: string;
    source: string;
    branch: string;
    total: number;
    categories: { value: string; label: string }[];
    category_counts: { value: string; count: number }[];
    runtime_counts: { value: string; count: number }[];
    untranslated_count: number;
    untranslated: { repo: string; path: string; field: string; text: string }[];
    recent: { url: string; name: string; path: string; commit_title: string; commit_url: string; date: string; updated_at: string }[];
}
