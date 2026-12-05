import * as React from 'react';

/** Describes what a changelog request action did, for use in request-status notification emails. */
export function actionPhrase(requestType: string, entryTitle?: string, projectName?: string): React.ReactNode {
    const title = entryTitle ? <strong>&ldquo;{entryTitle}&rdquo;</strong> : null;
    const proj = projectName ? <strong>{projectName}</strong> : null;
    switch (requestType) {
        case 'ALLOW_PUBLISH':
            return title ? <>publish {title} in {proj}</> : <>publish an entry in {proj}</>;
        case 'DELETE_ENTRY':
            return title ? <>delete {title} from {proj}</> : <>delete an entry from {proj}</>;
        case 'DELETE_PROJECT':
            return <>delete the project {proj}</>;
        case 'DELETE_TAG':
            return <>delete a tag from {proj}</>;
        case 'ALLOW_SCHEDULE':
            return title ? <>schedule {title} in {proj}</> : <>schedule an entry in {proj}</>;
        default:
            return <>{requestType.replace(/_/g, ' ').toLowerCase()} in {proj}</>;
    }
}
