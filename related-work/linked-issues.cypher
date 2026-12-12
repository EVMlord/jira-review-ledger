MATCH (item:JiraWorkItem {ari: $id})-[:jira_work_item_links_jira_work_item]->(linked:JiraWorkItem) RETURN linked
UNION
MATCH (linked:JiraWorkItem)-[:jira_work_item_links_jira_work_item]->(item:JiraWorkItem {ari: $id}) RETURN linked
