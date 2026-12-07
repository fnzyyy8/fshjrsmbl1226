import {createProjectRequest} from '@/domains/projects/api';
import {emptyProjectForm, ProjectForm} from '@/domains/projects/components/project-form';

export default function CreateProjectScreen() {
    return (
        <ProjectForm
            defaultValues={emptyProjectForm}
            toRequest={createProjectRequest}
            successMessage="Proyek berhasil ditambahkan."
        />
    );
}
