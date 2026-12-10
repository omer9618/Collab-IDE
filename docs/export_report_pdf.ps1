param(
    [string]$DocxPath = "C:\Users\Admin\Downloads\CollabIDE-demo\docs\CollabIDE_Final_FYP_Report.docx",
    [string]$PdfPath  = "C:\Users\Admin\Downloads\CollabIDE-demo\docs\CollabIDE_Final_FYP_Report.pdf"
)

Write-Host "Launching Microsoft Word COM automation..."
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0

try {
    Write-Host "Opening $DocxPath..."
    $doc = $word.Documents.Open($DocxPath, $false, $false)
    
    Write-Host "Updating Table of Contents and Fields..."
    try {
        if ($doc.TablesOfContents.Count -ge 1) {
            $doc.TablesOfContents.Item(1).Update()
            Write-Host "TOC updated successfully!"
        }
    } catch {
        Write-Warning "TOC update encountered notice: $_"
    }

    $doc.Fields.Update()
    $pages = $doc.ComputeStatistics(2)
    Write-Host "Document page count: $pages pages"

    Write-Host "Exporting to PDF: $PdfPath..."
    $doc.ExportAsFixedFormat($PdfPath, 17) # 17 = wdExportFormatPDF
    
    $doc.Save()
    $doc.Close($false)
    Write-Host "Successfully compiled and exported $PdfPath ($pages pages)!"
} finally {
    $word.Quit()
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
}
