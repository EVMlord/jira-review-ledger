MATCH (item:JiraWorkItem {ari: $id})-[:jira_work_item_links_jira_work_item]->(linked:JiraWorkItem) RETURN linked
