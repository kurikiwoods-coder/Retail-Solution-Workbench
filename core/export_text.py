from core.localization import ENGLISH_LOCALE


_PRODUCT_NAME = "RetailForge Studio"


def product_signature(locale):
    edition = "08J Bilingual Edition" if locale == ENGLISH_LOCALE else "08J 双语版"
    return f"{_PRODUCT_NAME} — {edition}"


def report_title(locale):
    name = product_signature(locale)
    return f"{name} · Report" if locale == ENGLISH_LOCALE else f"{name} · 报告"


_CHINESE = {
    "Report version": "报告版本",
    "Project summary": "项目摘要",
    "Maturity scores and coverage": "成熟度评分与覆盖率",
    "Requirement and Fit-Gap matrix": "需求与适配差距矩阵",
    "Business value and scenarios": "业务价值与测算情景",
    "Assumptions": "假设",
    "Risks": "风险",
    "Provenance": "来源追溯",
    "Field": "字段",
    "Value": "值",
    "Status": "状态",
    "Series": "报告系列",
    "Version": "版本",
    "Created": "创建时间",
    "Reviewer": "审核人",
    "Approval reason": "审批理由",
    "Customer": "客户",
    "Project": "项目",
    "Project ID": "项目 ID",
    "Project revision": "项目修订版本",
    "Store count": "门店数量",
    "Scope included": "纳入范围",
    "Scope excluded": "排除范围",
    "Systems": "系统",
    "Assessment": "评估",
    "Assessment ID": "评估 ID",
    "Assessment revision": "评估修订版本",
    "Rubric version": "评分规则版本",
    "Coverage": "覆盖率",
    "Critical blockers": "关键阻断项",
    "Review boundary": "审核口径",
    "Only current human approvals classify coverage. Draft, rejected and stale decisions are UNKNOWN.": (
        "覆盖分类仅采用当前有效的人工审批。草稿、已驳回和已过期的决定均归为未知。"
    ),
    "Scenario": "测算情景",
    "Scenario ID": "情景 ID",
    "Scenario revision": "情景修订版本",
    "Formula version": "公式版本",
    "Currency": "币种",
    "Horizon (years)": "测算周期（年）",
    "Calculation": "计算口径",
    "Nominal, undiscounted cash flows. Inventory capital release is a separate one-time measure.": (
        "使用未折现的名义现金流。库存资金释放单独作为一次性指标列示。"
    ),
    "Report risk {index}": "报告风险 {index}",
    "N/A": "不适用",
    "Rubric completeness": "评分规则完整性",
    "INCOMPLETE · Dimensions without questions: {dimensions}": "不完整 · 缺少问题的维度：{dimensions}",
    "Overall": "总体",
    "No questions configured": "尚未配置问题",
    "INCOMPLETE": "不完整",
    "Score {score}; coverage {answered}/{applicable} ({coverage}); UNKNOWN {unknown}; N/A {not_applicable}": (
        "评分 {score}；覆盖率 {answered}/{applicable}（{coverage}）；未知 {unknown}；不适用 {not_applicable}"
    ),
    "Dimension {dimension}": "维度 {dimension}",
    "Weight {weight}": "权重 {weight}",
    "{prompt} · {answer} · Weight {weight} · Evidence {evidence}": (
        "{prompt} · {answer} · 权重 {weight} · 证据 {evidence}"
    ),
    "{dimension} priority": "{dimension}优先顺序",
    "Impact {impact} · Feasibility {feasibility} · {rationale}": (
        "影响 {impact} · 可行性 {feasibility} · {rationale}"
    ),
    "In scope": "范围内",
    "Out of scope": "范围外",
    "revision": "修订版本",
    "domain": "业务领域",
    "priority": "优先级",
    "stakeholder": "利益相关方",
    "acceptance criterion": "验收标准",
    "evidence": "证据",
    "review ID": "审核 ID",
    "reviewed requirement revision": "已审核需求修订版本",
    "saved decision": "已保存决定",
    "saved classification": "已保存分类",
    "reviewer": "审核人",
    "rationale": "理由",
    "assumptions": "假设",
    "constraints": "约束",
    "critical blocker": "关键阻断项",
    "invalidation": "失效原因",
    "invalidation time": "失效时间",
    "reviewed candidate": "已审核候选项",
    "previously reviewed evidence": "此前已审核的证据",
    "{scenario} initial cost": "{scenario}初始成本",
    "TCO": "总拥有成本（TCO）",
    "total benefits": "总收益",
    "ROI status": "投资回报率状态",
    "payback (years)": "回收期（年）",
    "payback status": "回收状态",
    "payback timing": "回收时点算法",
    "inventory capital release": "库存资金释放",
    "{scenario} ROI": "{scenario}投资回报率",
    "{scenario} year {year}": "{scenario}第 {year} 年",
    "Net benefit {net} · benefits {benefits} · recurring costs {costs} · cumulative cash flow {cumulative}": (
        "净收益 {net} · 收益 {benefits} · 经常性成本 {costs} · 累计现金流 {cumulative}"
    ),
    "cost": "成本",
    "benefit": "收益",
    "{scenario} inventory inputs": "{scenario}库存参数",
    "Annual COGS {cogs} · days reduced {days}": "年度销售成本 {cogs} · 减少天数 {days}",
    "Evidence": "证据",
    "Source revision": "来源修订版本",
    "Capability": "能力",
    "Review": "审核",
    "{status} | Version {version}": "{status} | 版本 {version}",
    "Reviewed by {reviewer}": "审核人 {reviewer}",
    "Scope": "范围",
    "Exclusions": "排除项",
    "Dependencies": "依赖项",
    "Phased roadmap": "分阶段路线图",
    "Acceptance criteria": "验收标准",
    "Selected option": "选定方案",
    "Alternative": "备选方案",
    "{title}, revision {revision}, {locator}: {excerpt}": "{title}，修订版本 {revision}，{locator}：{excerpt}",
    "{process} diagram": "{process}流程图",
    "Process diagram {number}": "流程图 {number}",
}

_VALUES = {
    "ACHIEVED": "已回收",
    "ACTIVE": "有效",
    "APPROVED": "已批准",
    "ARCHIVED": "已归档",
    "AS-IS": "现状",
    "CALCULATED": "已计算",
    "CONFIGURATION": "配置适配",
    "CRITICAL": "关键",
    "CUSTOMIZATION": "定制开发",
    "DRAFT": "草稿",
    "HIGH": "高",
    "INTEGRATION": "集成",
    "LOW": "低",
    "MANUAL": "人工",
    "MEDIUM": "中",
    "NON_POSITIVE_NET": "净收益非正",
    "NOT_APPLICABLE": "不适用",
    "NOT_REACHED": "未达到回收",
    "REJECTED": "已驳回",
    "RETIRED": "已停用",
    "RULE": "规则匹配",
    "STABLE": "稳定净现金流",
    "STALE": "已过期",
    "STANDARD": "标准适配",
    "TO-BE": "目标",
    "UNKNOWN": "未知",
    "UNSUPPORTED": "不支持",
    "UNVERIFIED": "未验证",
    "VERIFIED": "已验证",
    "YEAR_END_CUMULATIVE": "年末累计现金流",
    "ZERO_TCO": "总拥有成本为零",
}


def translate(locale, message, **fields):
    template = message if locale == ENGLISH_LOCALE else _CHINESE[message]
    return template.format(**fields) if fields else template


def option_label(locale, value):
    if locale == ENGLISH_LOCALE:
        return value
    if isinstance(value, bool):
        return "是" if value else "否"
    return _VALUES.get(value, value)


def process_kind(locale, kind):
    return option_label(locale, kind.replace("_", "-"))
